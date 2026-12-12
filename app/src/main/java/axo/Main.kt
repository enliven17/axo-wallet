package axo
import android.app.Activity
import android.os.Bundle
import android.content.Intent
import android.net.Uri
import android.security.keystore.*
import android.util.Base64
import android.webkit.*
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.security.KeyStore
import javax.crypto.*
import javax.crypto.spec.GCMParameterSpec
import kotlin.concurrent.thread

class Main: Activity(){
    lateinit var web: WebView
    val linux by lazy { Linux(this) }
    val prefs by lazy { getSharedPreferences("axo",0) }
    var login: LoginSession?=null
    fun emit(data:JSONObject)=runOnUiThread {
        web.evaluateJavascript("window.eventAxo?.("+data.toString()+")",null)
    }
    inner class Bridge {
        @JavascriptInterface @Synchronized fun seed():String {
            val store=KeyStore.getInstance("AndroidKeyStore").apply{load(null)}
            val key=store.getKey("axo",null) ?: KeyGenerator.getInstance("AES","AndroidKeyStore").run {
                init(KeyGenParameterSpec.Builder("axo",KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes("GCM").setEncryptionPaddings("NoPadding").build())
                generateKey()
            }
            val cipher=Cipher.getInstance("AES/GCM/NoPadding")
            val saved=prefs.getString("seed",null)
            val raw=if(saved==null){
                val bytes=ByteArray(64).also{java.security.SecureRandom().nextBytes(it)}
                cipher.init(Cipher.ENCRYPT_MODE,key)
                check(prefs.edit().putString("seed",Base64.encodeToString(cipher.iv+cipher.doFinal(bytes),2)).commit())
                bytes
            }else{
                val data=Base64.decode(saved,2)
                cipher.init(Cipher.DECRYPT_MODE,key,GCMParameterSpec(128,data,0,12))
                cipher.doFinal(data,12,data.size-12)
            }
            return Base64.encodeToString(raw,2)
        }
        @JavascriptInterface fun connected(id:String)=provider(id).isConnected(linux,prefs)
        fun provider(id:String):Provider=if(id=="claude") ClaudeProvider else CodexProvider
        @JavascriptInterface fun action(id:String,op:String,text:String){
            val p=provider(id)
            thread {
                try {
                    when(op){
                        "logout"->{p.signOut(linux,prefs);emit(JSONObject().put("stage","done"))}
                        "code"->login?.submit(text)
                        "login"->{
                            login?.cancel()
                            if(!linux.isReady)linux.install{step,n,_->emit(JSONObject().put("stage",step+" "+(n?.toString() ?: "")))}
                            emit(JSONObject().put("stage","Installing "+p.name))
                            if(!p.isInstalled(linux))check(p.install(linux){_,_->}==0)
                            login=p.login(linux,prefs,::emit){url->
                                val uri=Uri.parse(url)
                                if(uri.scheme=="https")startActivity(Intent(Intent.ACTION_VIEW,uri))
                            }
                        }
                        "ask"->{
                            check(p.isConnected(linux,prefs))
                            val proc=linux.start(p.command(null,text),p.env(prefs),false)
                            thread {proc.errorStream.use{it.bufferedReader().forEachLine{}}}
                            proc.outputStream.bufferedWriter().use{it.write(text)}
                            val answer=proc.inputStream.bufferedReader().readText()
                            check(proc.waitFor()==0 && answer.isNotBlank())
                            emit(JSONObject().put("reply",answer))
                        }
                    }
                }catch(e:Exception){emit(JSONObject().put("stage","error").put("text",e.message))}
            }
        }
    }
    @Suppress("DEPRECATION")
    override fun onBackPressed(){
        web.evaluateJavascript("window.axoBack?.()"){handled->
            if(handled!="true") moveTaskToBack(true)
        }
    }
    override fun onCreate(state:Bundle?){
        super.onCreate(state)
        window.statusBarColor=0xff07080a.toInt()
        val loader=WebViewAssetLoader.Builder().addPathHandler("/assets/",WebViewAssetLoader.AssetsPathHandler(this)).build()
        web=WebView(this).apply { isVerticalScrollBarEnabled=false; isHorizontalScrollBarEnabled=false }
        val frame=android.widget.FrameLayout(this).apply{setBackgroundColor(0xff07080a.toInt()); addView(web)}
        setContentView(frame)
        frame.setOnApplyWindowInsetsListener { v,i ->
            v.setPadding(0,i.systemWindowInsetTop,0,i.systemWindowInsetBottom); i.consumeSystemWindowInsets()
        }
        web.settings.apply{javaScriptEnabled=true;domStorageEnabled=true;allowFileAccess=false;allowContentAccess=false}
        web.webViewClient=object:WebViewClient(){
            override fun shouldOverrideUrlLoading(v:WebView,r:WebResourceRequest)=true
            override fun shouldInterceptRequest(v:WebView,r:WebResourceRequest)=loader.shouldInterceptRequest(r.url)
        }
        web.addJavascriptInterface(Bridge(),"Axo")
        web.loadUrl("https://appassets.androidplatform.net/assets/web/index.html")
    }
}
