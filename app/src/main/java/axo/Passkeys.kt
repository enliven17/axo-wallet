package axo

import android.app.Activity
import androidx.credentials.*
import com.upokecenter.cbor.CBORObject
import org.bouncycastle.asn1.ASN1Integer
import org.bouncycastle.asn1.ASN1Sequence
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.math.BigInteger
import java.security.*
import java.security.spec.*
import java.util.Base64

private const val RP = "axowallet.xyz"
private const val ORIGIN = "android:apk-key-hash:p2Um_BntSwHvle00zLFM1xit6g3ueQKZW-JXPgiw7k8"
private fun ByteArray.url() = Base64.getUrlEncoder().withoutPadding().encodeToString(this)
private fun String.unurl() = Base64.getUrlDecoder().decode(this)
private fun JSONObject.data(name:String) = getString(name).unurl()

object WebAuthn {
    fun checkClient(raw:ByteArray, challenge:ByteArray, kind:String) {
        require(raw.size<=1024)
        val json=JSONObject(String(raw,Charsets.UTF_8))
        require(json.getString("type")=="webauthn."+kind && json.getString("origin")==ORIGIN)
        require(!json.optBoolean("crossOrigin") && json.getString("challenge")==challenge.url())
    }
    fun checkAuth(auth:ByteArray, creating:Boolean) {
        require(auth.size>=37 && auth.copyOf(32).contentEquals(sha(RP.toByteArray())))
        require((auth[32].toInt() and 0x45)==(if(creating)0x45 else 5))
    }
    fun registration(attestation:ByteArray,id:ByteArray):ByteArray {
        require(attestation.size<=65536 && id.size in 1..1023)
        val auth=CBORObject.DecodeFromBytes(attestation)["authData"].GetByteString()
        checkAuth(auth,true)
        val n=(auth[53].toInt() and 255)*256+(auth[54].toInt() and 255)
        require(n==id.size && auth.copyOfRange(55,55+n).contentEquals(id))
        val cose=CBORObject.Read(ByteArrayInputStream(auth,55+n,auth.size-55-n))
        fun field(i:Int)=cose[CBORObject.FromObject(i)]
        require(field(1).AsInt32()==2 && field(3).AsInt32()==-7 && field(-1).AsInt32()==1)
        val x=field(-2).GetByteString()
        val y=field(-3).GetByteString()
        require(x.size==32 && y.size==32)
        return byteArrayOf(4)+x+y
    }
    fun verify(point:ByteArray,auth:ByteArray,client:ByteArray,der:ByteArray):ByteArray {
        require(point.size==65 && point[0].toInt()==4 && auth.size<=512 && client.size<=1024)
        checkAuth(auth,false)
        val params=AlgorithmParameters.getInstance("EC").apply {
            init(ECGenParameterSpec("secp256r1"))
        }.getParameterSpec(ECParameterSpec::class.java)
        val xy=ECPoint(BigInteger(1,point.copyOfRange(1,33)),BigInteger(1,point.copyOfRange(33,65)))
        val publicKey=KeyFactory.getInstance("EC").generatePublic(ECPublicKeySpec(xy,params))
        require(Signature.getInstance("SHA256withECDSA").run {
            initVerify(publicKey)
            update(auth)
            update(sha(client))
            verify(der)
        })
        val seq=ASN1Sequence.getInstance(der)
        fun number(index:Int)=ASN1Integer.getInstance(seq.getObjectAt(index)).positiveValue
        fun fixed(n:BigInteger):ByteArray {
            require(n.signum()>0 && n<params.order)
            val raw=n.toByteArray()
            return (ByteArray(32)+raw).copyOfRange(raw.size,raw.size+32)
        }
        val s=number(1)
        return fixed(number(0))+fixed(s.min(params.order-s))
    }
}

class Passkeys(private val app:Activity) {
    private val manager by lazy { CredentialManager.create(app) }

    suspend fun create(payer:String, purpose:String="Vault"):ByteArray {
        val challenge=randomBytes(32)
        val label="Axo "+purpose+" "+payer.take(6)+"..."+payer.takeLast(5)
        val uid=randomBytes(32).url() // retries must never overwrite a deployed vault credential
        val json="""{
          "rp":{"id":"$RP","name":"Axo Wallet"},
          "user":{"id":"$uid","name":"$label","displayName":"$label"},
          "challenge":"${challenge.url()}","pubKeyCredParams":[{"type":"public-key","alg":-7}],
          "authenticatorSelection":{"residentKey":"required","requireResidentKey":true,"userVerification":"required"},
          "timeout":60000,"attestation":"none"
        }"""
        val response=manager.createCredential(app,CreatePublicKeyCredentialRequest(json)) as CreatePublicKeyCredentialResponse
        val registration=JSONObject(response.registrationResponseJson)
        val result=registration.getJSONObject("response")
        WebAuthn.checkClient(result.data("clientDataJSON"),challenge,"create")
        val id=registration.data("rawId")
        val key=WebAuthn.registration(result.data("attestationObject"),id)
        // Require a successful assertion before offering this key for permanent enrollment.
        assertKey(key,randomBytes(32),id)
        return key
    }

    suspend fun assertKey(key:ByteArray,challenge:ByteArray,id:ByteArray?=null):List<ByteArray> {
        val allow=if(id==null)"[]" else """[{"type":"public-key","id":"${id.url()}"}]"""
        val json="""{"rpId":"$RP","challenge":"${challenge.url()}","timeout":60000,
            "allowCredentials":$allow,"userVerification":"required"}"""
        val request=GetCredentialRequest(listOf(GetPublicKeyCredentialOption(json)))
        val credential=manager.getCredential(app,request).credential as PublicKeyCredential
        val assertion=JSONObject(credential.authenticationResponseJson)
        if(id!=null)require(assertion.data("rawId").contentEquals(id))
        val result=assertion.getJSONObject("response")
        val client=result.data("clientDataJSON")
        WebAuthn.checkClient(client,challenge,"get")
        val auth=result.data("authenticatorData")
        val signature=WebAuthn.verify(key,auth,client,result.data("signature"))
        return listOf(auth,client,signature)
    }
}
