package axo

import org.junit.Assert.*
import org.junit.Test
import java.io.File
import java.util.Base64

class WalletTest {
    private val recovery=Recovery(File("src/main/assets/english.txt").readLines())
    private val id="CCR4Y5HVH4S47RK4Y6XEPJRPW5VZSKYKUDI3FM6I7HML2TGLQRR73BDQ"
    private fun ByteArray.hex()=joinToString("") { "%02x".format(it) }

    @Test fun bip39() {
        val words="abandon ".repeat(23)+"art"
        assertEquals(words,recovery.phrase(ByteArray(32)))
        assertArrayEquals(ByteArray(32),recovery.parse(words))
        assertTrue(recovery.seed(ByteArray(32)).hex().startsWith("408b285c123836004f4b8842c89324c1"))
        assertThrows(IllegalArgumentException::class.java){recovery.parse("abandon ".repeat(24))}
        repeat(5) {
            val entropy=randomBytes(32)
            assertArrayEquals(entropy,recovery.parse(recovery.phrase(entropy)))
        }
    }

    @Test fun encryptedBackups() {
        fun password()="test password only".toCharArray()
        for(size in listOf(32,64)){
            val input=randomBytes(size)
            val data=Backup.pack(input,id,password())
            val (material,address)=Backup.unpack(data,password())
            assertEquals(id,address)
            assertArrayEquals(input,material)
            assertThrows(Exception::class.java){Backup.unpack(data,"wrong password".toCharArray())}
            data[data.lastIndex]=data.last().inc()
            assertThrows(Exception::class.java){Backup.unpack(data,password())}
        }
    }

    @Test fun stellarSdkAndNobleVectors() {
        val signer=Signer(ByteArray(64))
        assertEquals("GA5WUJ54Z23KILLCUOUNAKTPBVZWKMQVO4O6EQ5GHLAERIMLLHNCSKYH",signer.payer)
        assertEquals(id,signer.expected)
        assertEquals("eb4e7302842153b0fa19e8620739ad258af4929c26dd89079a7ec7d4282208e1",sha(signer.pq).hex())
        val raw=Base64.getDecoder().decode("zuAwLVmETTK9ypFcggPdRLM/u37cGQUeo3q+3yjs1HIAAAACAAAAADtqJ7zOtqQtYqOo0CpvDXNlMhV3HeJDpjrASKGLWdopAAAD6AAAAAAAAAACAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAYAAAAAAAAAAHXkotywnA8z+r365/0701QSlWouXn8m0UOoshCtNHOYQAAAAh0cmFuc2ZlcgAAAAMAAAASAAAAAAAAAAA7aie8zrakLWKjqNAqbw1zZTIVdx3iQ6Y6wEihi1naKQAAABIAAAABo8x09T8lz8Vcx65Hpi+3a5krCqDRsrPI+di9TMuEY/0AAAAKAAAAAAAAAAAAAAAAO5rKAAAAAAAAAAAA")
        assertTrue(signer.reviewFee(raw,id,byteArrayOf()).startsWith("Deposit 100"))
        assertEquals(64,signer.sign(false,raw).size)
        assertEquals(2420,signer.sign(true,raw).size)
        raw[0]=0
        assertThrows(IllegalArgumentException::class.java){signer.reviewFee(raw,id,byteArrayOf())}
    }
}
