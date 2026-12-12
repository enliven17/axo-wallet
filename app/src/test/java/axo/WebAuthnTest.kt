package axo

import com.upokecenter.cbor.CBORObject
import org.junit.Assert.*
import org.junit.Test
import java.security.*
import java.security.spec.ECGenParameterSpec

class WebAuthnTest {
    private val auth=sha("axowallet.xyz".toByteArray())+byteArrayOf(5,0,0,0,0)
    private val client="test client data".toByteArray()
    private val keys=KeyPairGenerator.getInstance("EC").apply{
        initialize(ECGenParameterSpec("secp256r1"))
    }.generateKeyPair()
    private val point=keys.public.encoded.takeLast(65).toByteArray()

    @Test fun androidRegistrationAndAssertion() {
        val id=randomBytes(32)
        val cose=CBORObject.NewMap().Add(1,2).Add(3,-7).Add(-1,1)
            .Add(-2,point.copyOfRange(1,33)).Add(-3,point.copyOfRange(33,65))
        val data=auth.copyOf().apply{this[32]=0x45}+ByteArray(16)+byteArrayOf(0,32)+id+cose.EncodeToBytes()
        val response=CBORObject.NewMap().Add("authData",data).EncodeToBytes()
        assertArrayEquals(point,WebAuthn.registration(response,id))
        assertThrows(IllegalArgumentException::class.java){WebAuthn.registration(response,randomBytes(32))}
        val signature=Signature.getInstance("SHA256withECDSA").run{
            initSign(keys.private)
            update(auth+sha(client))
            sign()
        }
        val proof=WebAuthn.verify(point,auth,client,signature)
        assertEquals(64,proof.size)
        assertTrue(Signature.getInstance("SHA256withECDSAinP1363Format").run {
            initVerify(keys.public)
            update(auth+sha(client))
            verify(proof)
        })
        assertThrows(IllegalArgumentException::class.java){WebAuthn.verify(point,auth,client+1,signature)}
        assertThrows(IllegalArgumentException::class.java){WebAuthn.checkAuth(auth.copyOf().apply{this[32]=1},false)}
        assertThrows(IllegalArgumentException::class.java){WebAuthn.checkAuth(auth.copyOf().apply{this[1]=0;this[2]=0},false)}
    }
}
