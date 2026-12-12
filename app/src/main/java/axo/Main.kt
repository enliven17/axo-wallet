package axo
import android.app.Activity
import android.os.Bundle
import android.content.Intent
import android.net.Uri
import android.webkit.*
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import kotlin.concurrent.thread

class Main: Activity(){
    lateinit var web: WebView
    val linux by lazy { Linux(this) }
    val prefs by lazy { getSharedPreferences("axo",0) }
    var login: LoginSession?=null
    fun emit(data:JSONObject)=runOnUiThread {
        web.evaluateJavascript("window.eventAxo?.("+data.toString()+")",null)
    }
    val wallet by lazy { Wallet(this) }
    override fun onDestroy(){ wallet.close();super.onDestroy() }
    override fun onStop(){ wallet.stop();super.onStop() }
    override fun onResume(){ super.onResume();wallet.resume() }
    override fun onActivityResult(request:Int,result:Int,data:Intent?){
        super.onActivityResult(request,result,data)
        wallet.result(request,if(result==RESULT_OK)data?.data else null)
    }
    inner class Bridge {
        private val dictionary by lazy { assets.open("english.txt").bufferedReader().use{it.readLines().toSet()} }
        @JavascriptInterface fun sensitive(text:String):Boolean {
            var count=0
            for(word in text.lowercase().split(Regex("[^a-z]+"))){
                count=if(word in dictionary) count+1 else 0
                if(count>=12)return true
            }
            return false
        }
        @JavascriptInterface fun identity()=wallet.identity
        @JavascriptInterface fun hasPasskey()=wallet.hasPasskey()
        @JavascriptInterface fun passkey(action:String,key:String)=runOnUiThread{wallet.passkey(action,key)}
        @JavascriptInterface fun register(id:String)=wallet.register(id)
        @JavascriptInterface fun manage(op:String)=runOnUiThread{wallet.manage(op)}
        @JavascriptInterface fun sign(kind:String,raw:String)=runOnUiThread{wallet.sign(kind,raw)}
        @JavascriptInterface fun privacy()=runOnUiThread {
            startActivity(Intent(Intent.ACTION_VIEW,Uri.parse("https://stellarcope.xyz/docs/data-processing")))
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
    lateinit var launch:LaunchView
    override fun onCreate(state:Bundle?){
        super.onCreate(state)
        window.statusBarColor=0xff07080a.toInt()
        val loader=WebViewAssetLoader.Builder().addPathHandler("/assets/",WebViewAssetLoader.AssetsPathHandler(this)).build()
        web=WebView(this).apply { isVerticalScrollBarEnabled=false; isHorizontalScrollBarEnabled=false }
        val frame=android.widget.FrameLayout(this).apply{setBackgroundColor(0xff07080a.toInt()); addView(web)}
        launch=LaunchView(this)
        frame.addView(launch)
        setContentView(frame)
        frame.setOnApplyWindowInsetsListener { v,i ->
            v.setPadding(0,i.systemWindowInsetTop,0,i.systemWindowInsetBottom); i.consumeSystemWindowInsets()
        }
        web.settings.apply{javaScriptEnabled=true;domStorageEnabled=true;allowFileAccess=false;allowContentAccess=false}
        web.webViewClient=object:WebViewClient(){
            override fun onPageFinished(v:WebView,url:String){launch.dismiss()}
            override fun shouldOverrideUrlLoading(v:WebView,r:WebResourceRequest)=true
            override fun shouldInterceptRequest(v:WebView,r:WebResourceRequest)=loader.shouldInterceptRequest(r.url)
        }
        web.addJavascriptInterface(Bridge(),"Axo")
        window.addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE)
        val duration=if(android.animation.ValueAnimator.areAnimatorsEnabled()) 850L else 0L
        launch.postDelayed({
            if(!isDestroyed && !isFinishing) wallet.start()
        },duration)
    }
}
