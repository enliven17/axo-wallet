package axo

import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

fun randomBytes(n:Int) = ByteArray(n).also { SecureRandom().nextBytes(it) }
fun sha(bytes:ByteArray) = MessageDigest.getInstance("SHA-256").digest(bytes)
private fun derive(password:CharArray,salt:ByteArray,rounds:Int,bits:Int):ByteArray {
    val spec=PBEKeySpec(password,salt,rounds,bits)
    return try { SecretKeyFactory.getInstance("PBKDF2WithHmacSHA512").generateSecret(spec).encoded }
    finally { spec.clearPassword(); password.fill('\u0000') }
}

class Recovery(private val words:List<String>) {
    init { require(words.size==2048 && words.distinct().size==2048) }
    fun phrase(entropy:ByteArray):String {
        require(entropy.size==32)
        val data=entropy+sha(entropy)[0]
        return (0..23).joinToString(" ") { n ->
            var index=0
            for(i in n*11 until n*11+11)
                index=index*2+((data[i/8].toInt() shr (7-i%8)) and 1)
            words[index]
        }
    }
    fun parse(input:String):ByteArray {
        val list=input.trim().lowercase().split(Regex("\\s+"))
        require(list.size==24)
        val data=ByteArray(33)
        list.forEachIndexed { n,word ->
            val index=words.indexOf(word)
            require(index>=0)
            for(i in 0..10) {
                val pos=n*11+i
                data[pos/8]=(data[pos/8].toInt() or (((index shr (10-i)) and 1) shl (7-pos%8))).toByte()
            }
        }
        return data.copyOf(32).also { require(sha(it)[0]==data[32]) }
    }
    fun seed(material:ByteArray):ByteArray = when(material.size) {
        64 -> material.copyOf() // Original independent seeds
        32 -> derive(phrase(material).toCharArray(),"mnemonic".toByteArray(),2048,512)
        else -> error("Invalid wallet")
    }
}

// Fixed-size, authenticated Testnet format. Never deserialize untrusted objects.
object Backup {
    private val header="AXO-TESTNET-1".toByteArray()
    private fun crypt(mode:Int,password:CharArray,salt:ByteArray,iv:ByteArray,input:ByteArray):ByteArray {
        val key=derive(password,salt,600000,256)
        return try {
            Cipher.getInstance("AES/GCM/NoPadding").run {
                init(mode,SecretKeySpec(key,"AES"),GCMParameterSpec(128,iv))
                updateAAD(header)
                doFinal(input)
            }
        } finally { key.fill(0) }
    }
    fun pack(material:ByteArray,vault:String,password:CharArray):ByteArray {
        require(password.size>=12 && material.size in listOf(32,64))
        require(vault.isEmpty() || vault.matches(Regex("C[A-Z2-7]{55}")))
        val salt=randomBytes(16)
        val iv=randomBytes(12)
        val raw=byteArrayOf(material.size.toByte())+material+vault.toByteArray()
        return try { header+salt+iv+crypt(Cipher.ENCRYPT_MODE,password,salt,iv,raw) }
        finally { raw.fill(0) }
    }
    fun unpack(data:ByteArray,password:CharArray):Pair<ByteArray,String> {
        val n=header.size
        require(data.size in 89..200 && data.copyOf(n).contentEquals(header))
        val raw=crypt(Cipher.DECRYPT_MODE,password,data.copyOfRange(n,n+16),
            data.copyOfRange(n+16,n+28),data.copyOfRange(n+28,data.size))
        try {
            val size=raw[0].toInt()
            require(size==32 || size==64)
            val id=String(raw,1+size,raw.size-size-1)
            require(id.isEmpty() || id.matches(Regex("C[A-Z2-7]{55}")))
            return raw.copyOfRange(1,1+size) to id
        } finally { raw.fill(0) }
    }
}
