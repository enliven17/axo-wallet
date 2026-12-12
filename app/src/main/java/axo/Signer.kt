package axo

import org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters
import org.bouncycastle.crypto.params.ParametersWithRandom
import org.bouncycastle.crypto.signers.Ed25519Signer
import org.bouncycastle.pqc.crypto.mldsa.*
import org.bouncycastle.util.encoders.Base32
import org.stellar.sdk.xdr.*
import java.math.BigDecimal
import java.nio.ByteBuffer

private val network=sha("Test SDF Network ; September 2015".toByteArray())
private const val XLM="CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC"
private fun int(x:Int)=ByteBuffer.allocate(4).putInt(x).array()
private fun strKey(type:Int,raw:ByteArray):String {
    require(raw.size==32)
    val bytes=byteArrayOf(type.toByte())+raw
    var crc=0
    for(b in bytes) {
        crc=crc xor ((b.toInt() and 255) shl 8)
        repeat(8){ crc=(crc shl 1) xor if(crc and 32768!=0) 0x1021 else 0 }
    }
    return Base32.toBase32String(bytes+crc.toByte()+(crc shr 8).toByte())
}
private fun SCAddress.id()=when {
    contractId!=null -> strKey(16,contractId.contractID.hash)
    else -> strKey(48,accountId.accountID.ed25519.uint256)
}
private fun SCVal.amount():String {
    require(i128.hi.int64==0L && i128.lo.uint64.number.signum()>0)
    return BigDecimal(i128.lo.uint64.number,7).stripTrailingZeros().toPlainString()
}

class Signer(seed:ByteArray) {
    private val ed=Ed25519PrivateKeyParameters(seed,0)
    private val ml=MLDSAPrivateKeyParameters(MLDSAParameters.ml_dsa_44,seed.copyOfRange(32,64))
    val fee=ed.generatePublicKey().encoded
    val pq=ml.publicKey
    val payer=strKey(48,fee)
    // ENVELOPE_TYPE_CONTRACT_ID, network, preimage from account, zero salt
    val expected=strKey(16,sha(int(8)+network+int(0)+int(0)+int(0)+fee+ByteArray(32)))

    fun reviewPayment(raw:ByteArray,vault:String):String {
        val vector=SCVal.fromXdrByteArray(raw)
        require(vector.toXdrByteArray().contentEquals(raw))
        val a=vector.vec.scVec
        require(a.size==6 && a[0].bytes.scBytes.contentEquals(network) && a[1].address.id()==vault)
        require(a[4].u64!=null)
        val now=System.currentTimeMillis()/1000
        require(a[5].u64.uint64.number.longValueExact() in now..now+180)
        return "Send "+a[3].amount()+" test XLM to\n"+a[2].address.id()
    }
    fun reviewFee(raw:ByteArray,vault:String,wasm:ByteArray,passkey:ByteArray?=null):String {
        val payload=TransactionSignaturePayload.fromXdrByteArray(raw)
        require(payload.toXdrByteArray().contentEquals(raw) && payload.networkId.hash.contentEquals(network))
        val tx=payload.taggedTransaction.tx
        require(tx.sourceAccount.ed25519.uint256.contentEquals(fee))
        val op=tx.operations.single()
        require(op.sourceAccount==null)
        val host=op.body.invokeHostFunctionOp.hostFunction
        val action=when {
            host.wasm!=null -> {
                require(vault.isEmpty() && host.wasm.contentEquals(wasm))
                "Upload Axo vault code"
            }
            host.createContractV2!=null -> {
                val create=host.createContractV2
                val from=create.contractIDPreimage.fromAddress
                require(vault.isEmpty() && from.address.id()==payer && from.salt.uint256.contentEquals(ByteArray(32)))
                require(create.executable.wasm_hash.hash.contentEquals(sha(wasm)))
                val args=create.constructorArgs
                require(args.size==(if(passkey==null)2 else 3) && args[0].bytes.scBytes.contentEquals(pq) && args[1].address.id()==XLM)
                if(passkey!=null) {
                    require(args[2].bytes.scBytes.contentEquals(passkey))
                    "Create a vault requiring both your passkey and ML-DSA-44"
                } else "Create your Axo vault"
            }
            else -> {
                val call=host.invokeContract
                val a=call.args
                val name=String(call.functionName.scSymbol.bytes)
                require(vault.isNotEmpty())
                if(name=="transfer") {
                    require(call.contractAddress.id()==XLM && a.size==3 && a[0].address.id()==payer &&
                        a[1].address.id()==vault && a[2].amount()=="100")
                    "Deposit 100 test XLM into your vault"
                } else {
                    require(name=="send" && call.contractAddress.id()==vault && a.size in listOf(4,7))
                    "Submit "+a[1].amount()+" test XLM to\n"+a[0].address.id()
                }
            }
        }
        val limit=tx.fee.uint32.number
        require(limit in 1L..100_000_000L)
        return action+"\n\nMaximum fee "+BigDecimal.valueOf(limit,7).stripTrailingZeros().toPlainString()+" XLM"
    }
    fun sign(payment:Boolean,raw:ByteArray):ByteArray {
        if(payment) return MLDSASigner().run {
            init(true,ParametersWithRandom(ml))
            update(raw,0,raw.size)
            generateSignature()
        }
        return Ed25519Signer().run {
            init(true,ed)
            update(sha(raw),0,32)
            generateSignature()
        }
    }
}
