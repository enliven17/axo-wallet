package axo

import android.app.*
import app.axo.wallet.R
import android.hardware.biometrics.*
import android.content.Intent
import android.net.Uri
import android.os.*
import android.security.keystore.*
import android.text.InputType
import android.util.Base64
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import android.widget.*
import java.security.KeyStore
import javax.crypto.*
import javax.crypto.spec.GCMParameterSpec
import kotlin.concurrent.thread
import kotlinx.coroutines.*
import org.json.JSONArray
import org.json.JSONObject

private fun ByteArray.b64()=Base64.encodeToString(this,Base64.NO_WRAP)
private fun String.decode()=Base64.decode(this,Base64.NO_WRAP)

class Wallet(private val app:Main) {
    private val prefs=app.prefs
    private val scope=MainScope()
    private val passkeys=Passkeys(app)
    private var challenge:ByteArray?=null
    private var enrollment:ByteArray?=null
    fun close() { scope.cancel() }

    private val unlockPoint get()=prefs.getString("unlockPoint",null)
    fun hasPasskey()=unlockPoint!=null

    private fun configureUnlock(enable:Boolean,done:(Boolean)->Unit) {
        auth("Confirm wallet settings",{done(false)}) {
            if(!active || !secure) { toast("Set up an Android screen lock first.");done(false);return@auth }
            if(!enable) {
                done(prefs.edit().remove("unlockPoint").commit())
                return@auth
            }
            pending=true
            scope.launch {
                try {
                    val material=read()
                    val payer=try { signer(material).payer } finally {material.fill(0)}
                    val point=passkeys.create(payer,"Unlock")
                    done(prefs.edit().putString("unlockPoint",point.b64()).commit())
                } catch(_:Exception){ done(false) }
                finally { endCredential() }
            }
        }
    }

    private fun endCredential(){
        pending=false
        if(background){active=false;app.web.visibility=android.view.View.INVISIBLE}
    }

    fun passkey(action:String,key:String) {
        fun finish(values:List<ByteArray> = emptyList()) {
            if(!app.isDestroyed)app.web.evaluateJavascript(
                "window.axoCredential?.("+JSONArray(values.map{it.b64()})+")",null)
        }
        if(!active || pending || background || dialog?.isShowing==true)return finish()
        if(action=="enable" || action=="disable") {
            configureUnlock(action=="enable"){ok->if(ok)finish(listOf(byteArrayOf(1))) else finish()}
            return
        }
        val digest=challenge
        challenge=null
        val create=action=="create"
        if(create && vault.isNotEmpty())return finish()
        if(!create && (action!="prove" || digest==null))return finish()
        fun request() {
            pending=true
            scope.launch {
                try {
                    if(create) {
                        val data=read()
                        val payer=try {signer(data).payer} finally {data.fill(0)}
                        val point=passkeys.create(payer)
                        enrollment=point
                        finish(listOf(point))
                    } else finish(passkeys.assertKey(key.decode(),requireNotNull(digest)))
                } catch(_:Exception) {
                    finish()
                } finally {
                    endCredential()
                }
            }
        }
        if(create) panel("Create a passkey",
            "Choose a credential provider and verify your new passkey. This vault will require that passkey for every payment, even after a recovery. Losing it can permanently lock your test funds.",
            "Continue",cancel={finish()}) {request()}
        else request()
    }
    private val recovery by lazy { Recovery(app.assets.open("english.txt").bufferedReader().use{it.readLines()}) }
    private val secure get()=app.getSystemService(KeyguardManager::class.java).isDeviceSecure
    private val exists get()=prefs.contains("seed")
    private val vault get()=prefs.getString("contract","")!!
    private var exporting:ByteArray?=null
    @Volatile private var active=false
    private var pending=false
    private var background=false
    private var loaded=false
    private var dialog:Dialog?=null
    @Volatile var identity=""
        private set

    private fun key(create:Boolean):java.security.Key {
        val store=KeyStore.getInstance("AndroidKeyStore").apply{load(null)}
        store.getKey("axo",null)?.let{return it}
        check(create && !exists)
        return KeyGenerator.getInstance("AES","AndroidKeyStore").run {
            init(KeyGenParameterSpec.Builder("axo",KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes("GCM").setKeySize(256).setEncryptionPaddings("NoPadding").build())
            generateKey()
        }
    }
    private fun read():ByteArray {
        val data=prefs.getString("seed",null)!!.decode()
        return Cipher.getInstance("AES/GCM/NoPadding").run {
            init(Cipher.DECRYPT_MODE,key(false),GCMParameterSpec(128,data,0,12))
            doFinal(data,12,data.size-12)
        }
    }
    private fun signer(material:ByteArray):Signer {
        val seed=recovery.seed(material)
        return try { Signer(seed) } finally { seed.fill(0) }
    }
    private fun info(keys:Signer,legacy:Boolean)=JSONObject().put("fee",keys.fee.b64())
        .put("pq",keys.pq.b64()).put("expected",keys.expected).put("legacy",legacy)
        .put("vault",vault).put("secure",secure).put("checked",prefs.getBoolean("checked",false)).toString()

    private fun open(material:ByteArray?=null,id:String="",checked:Boolean=false) {
        val raw=material ?: try { read() } catch(_:Exception) {
            return locked("Cannot read this wallet. Keep the app data and check your backup.")
        }
        try {
            val keys=signer(raw)
            if(material!=null) {
                check(!exists)
                require(raw.size==64 || id.isEmpty() || id==keys.expected)
                val cipher=Cipher.getInstance("AES/GCM/NoPadding")
                cipher.init(Cipher.ENCRYPT_MODE,key(true))
                check(prefs.edit().putString("seed",(cipher.iv+cipher.doFinal(raw)).b64())
                    .putString("contract",id).putBoolean("checked",checked).commit())
            }
            identity=info(keys,raw.size==64)
            active=true
            app.web.visibility=android.view.View.VISIBLE
            if(!loaded) {
                loaded=true
                app.web.loadUrl("https://appassets.androidplatform.net/assets/web/index.html")
            }
        } catch(_:Exception){ locked("Unable to open this wallet.") }
        finally { raw.fill(0) }
    }
    @Synchronized fun register(id:String):Boolean {
        if(!active || !id.matches(Regex("C[A-Z2-7]{55}"))) return false
        if(vault.isNotEmpty()) return vault==id
        val meta=JSONObject(identity)
        if(id!=meta.getString("expected") && !meta.getBoolean("legacy")) return false
        if(!prefs.edit().putString("contract",id).commit()) return false
        identity=meta.put("vault",id).toString()
        return true
    }
    private fun toast(s:String)=Toast.makeText(app,s,Toast.LENGTH_LONG).show()
    private val dp get()=app.resources.displayMetrics.density
    private fun round(fill:Int,radius:Float,edge:Int=0)=android.graphics.drawable.GradientDrawable().apply {
        setColor(fill);cornerRadius=radius*dp;if(edge!=0)setStroke(dp.toInt().coerceAtLeast(1),edge)
    }
    private val bold=android.graphics.Typeface.create(android.graphics.Typeface.DEFAULT,700,false)
    private fun field(hint:String,phrase:Boolean=false)=EditText(app).apply {
        this.hint=hint
        textSize=16f;setTextColor(-1);setHintTextColor(0xff6b7686.toInt())
        background=round(0xff0b0d11.toInt(),14f,0xff232932.toInt())
        val p=(14*dp).toInt();setPadding(p,p,p,p)
        layoutParams=LinearLayout.LayoutParams(-1,-2).apply{topMargin=(10*dp).toInt()}
        if(phrase)minLines=4
        inputType=InputType.TYPE_CLASS_TEXT or (if(phrase)
            InputType.TYPE_TEXT_FLAG_MULTI_LINE or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
            else InputType.TYPE_TEXT_VARIATION_PASSWORD)
        imeOptions=EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING
        importantForAutofill=android.view.View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
        isSaveEnabled=false
    }
    // the action a forced close takes (app sent to background): the safe choice, as a tap on it would
    private var escape:(()->Unit)?=null
    /** One Axo sheet: a floating dark card over the launch particles, with the app's own buttons. */
    private fun panel(title:String,text:String,yes:String,no:String="Cancel",
                      fields:List<EditText> = emptyList(),words:List<String> = emptyList(),
                      cancel:()->Unit={},ok:()->Unit) {
        val pad=(24*dp).toInt()
        val onLaunch=app.launch.parent!=null
        if(onLaunch)app.launch.raise()
        val d=Dialog(app,android.R.style.Theme_Material_Dialog_NoActionBar)
        fun choose(action:()->Unit)={_:android.view.View->escape=null;d.dismiss();action()}
        fun button(label:String,primary:Boolean,action:()->Unit)=Button(app).apply {
            this.text=label;isAllCaps=false;textSize=16f;typeface=bold;stateListAnimator=null
            setTextColor(if(primary)0xff07080a.toInt() else -1)
            background=round(if(primary)0xff70d6ff.toInt() else 0xff1a1f27.toInt(),16f)
            setOnClickListener(choose(action))
            layoutParams=LinearLayout.LayoutParams(-1,(54*dp).toInt()).apply{topMargin=(10*dp).toInt()}
        }
        val box=LinearLayout(app).apply {
            orientation=LinearLayout.VERTICAL
            setPadding(pad,pad,pad,pad)
            addView(ImageView(app).apply{setImageResource(R.drawable.axo_splash)},(40*dp).toInt(),(40*dp).toInt())
            addView(TextView(app).apply {
                this.text=title;textSize=26f;typeface=bold;letterSpacing=-.03f;setTextColor(-1)
                setPadding(0,(16*dp).toInt(),0,(8*dp).toInt())
            })
            addView(TextView(app).apply{this.text=text;textSize=15f;setTextColor(0xffa0aaba.toInt());setLineSpacing(4*dp,1f)})
            if(words.isNotEmpty()) addView(GridLayout(app).apply {
                columnCount=2
                words.forEachIndexed { i,word ->
                    addView(TextView(app).apply {
                        val n=android.text.SpannableString("%02d  %s".format(i+1,word))
                        n.setSpan(android.text.style.ForegroundColorSpan(0xff6b7686.toInt()),0,2,0)
                        this.text=n;textSize=15f;typeface=bold;setTextColor(-1)
                        background=round(0xff0b0d11.toInt(),12f,0xff232932.toInt())
                        val p=(12*dp).toInt();setPadding(p,p*3/4,p,p*3/4)
                    },GridLayout.LayoutParams(GridLayout.spec(i/2),GridLayout.spec(i%2,1f)).apply {
                        width=0;val m=(3*dp).toInt();setMargins(m,m,m,m)
                    })
                }
            },LinearLayout.LayoutParams(-1,-2).apply{topMargin=(14*dp).toInt();marginStart=-(3*dp).toInt();marginEnd=-(3*dp).toInt()})
            fields.forEach{(it.parent as? android.view.ViewGroup)?.removeView(it);addView(it)}
            addView(android.view.View(app),-1,(6*dp).toInt())
            addView(button(yes,true,ok))
            if(no.isNotEmpty())addView(button(no,false,cancel))
        }
        val card=ScrollView(app).apply {
            background=round(0xff12151b.toInt(),28f,0xff232932.toInt());clipToOutline=true
            isVerticalScrollBarEnabled=false;addView(box)
        }
        escape=if(no.isNotEmpty())cancel else ok
        dialog=d
        d.apply {
            setContentView(card)
            setCancelable(false)
            window?.apply {
                addFlags(WindowManager.LayoutParams.FLAG_SECURE)
                setBackgroundDrawable(android.graphics.drawable.ColorDrawable(0))
                setDimAmount(if(onLaunch)0f else .35f)
                setGravity(android.view.Gravity.BOTTOM)
                setLayout(-1,-2)
                decorView.setPadding((12*dp).toInt(),0,(12*dp).toInt(),(12*dp).toInt())
            }
            setOnDismissListener { if(dialog===it)dialog=null }
            show()
        }
        if(android.animation.ValueAnimator.areAnimatorsEnabled()) {
            card.alpha=0f;card.translationY=32*dp
            card.animate().alpha(1f).translationY(0f).setDuration(320)
                .setInterpolator(android.view.animation.PathInterpolator(.2f,.8f,.2f,1f)).start()
        }
    }
    private fun auth(title:String,fail:()->Unit,ok:()->Unit) {
        if(background || pending) return fail()
        if(!secure) {
            if(prefs.getBoolean("lockRequired",false)){ toast("Set a screen lock in Android settings to continue.");fail();return }
            panel(title,"No screen lock is set. Enable a PIN or biometrics in Android settings to protect Axo. Use test funds only.","Continue",cancel=fail,ok=ok)
            return
        }
        prefs.edit().putBoolean("lockRequired",true).apply()
        pending=true
        val builder=BiometricPrompt.Builder(app).setTitle(title)
        if(Build.VERSION.SDK_INT>=30) builder.setAllowedAuthenticators(
            BiometricManager.Authenticators.BIOMETRIC_STRONG or BiometricManager.Authenticators.DEVICE_CREDENTIAL)
        else builder.setDeviceCredentialAllowed(true)
        builder.build().authenticate(CancellationSignal(),app.mainExecutor,object:BiometricPrompt.AuthenticationCallback(){
            override fun onAuthenticationSucceeded(result:BiometricPrompt.AuthenticationResult) {
                pending=false
                if(background) fail() else ok()
            }
            override fun onAuthenticationError(code:Int,msg:CharSequence) {pending=false;fail()}
        })
    }
    fun start() { if(background){retryUnlock=true;return};if(exists) unlock() else welcome() }
    private fun deviceUnlock()=auth("Unlock Axo Wallet",{locked("Verify your identity to continue.")}){open()}
    private fun unlock(){
        val point=unlockPoint ?: return deviceUnlock()
        if(pending || background)return
        pending=true
        scope.launch {
            val ok=runCatching { passkeys.assertKey(point.decode(),randomBytes(32)) }.isSuccess
            pending=false
            if(app.isDestroyed)return@launch
            if(background){retryUnlock=true;return@launch}
            if(ok)open() else panel("Unlock Axo Wallet",
                "Select the Axo Unlock passkey or use your Android screen lock.",
                "Retry","Screen lock",cancel={deviceUnlock()}){unlock()}
        }
    }
    private var retryUnlock=false
    private fun locked(message:String) {
        panel("Axo Wallet",message,"Unlock","Close",cancel={app.finish()}){start()}
    }
    fun stop(){
        background=true
        if(!pending && active){
            active=false
            app.web.visibility=android.view.View.INVISIBLE
            dialog?.takeIf{it.isShowing}?.let { val run=escape;escape=null;it.dismiss();run?.invoke() }
        }
    }
    fun resume(){
        background=false
        if((loaded || retryUnlock) && !active && !pending && dialog?.isShowing!=true) {retryUnlock=false;start()}
    }
    private fun welcome(){
        panel("Your wallet. Your call.","Create a wallet with 24 recovery words or restore an Axo wallet on this device. Never share your words, even with Axo AI.","Create wallet","Import wallet",cancel={imports()}){
            showPhrase(randomBytes(32),true)
        }
    }
    private fun imports(){
        panel("Import wallet","Use your 24 Axo words or an encrypted .axo backup. Other Stellar wallets use different key paths.","24 words","Backup file",cancel={
            app.startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),71)
        }){
            val input=field("24 words in order",true)
            panel("Recovery phrase","Enter your English Axo phrase on this device.","Restore",fields=listOf(input),cancel={welcome()}){
                val data=runCatching{recovery.parse(input.text.toString())}.getOrNull()
                input.text.clear()
                if(data==null){toast("Check the words, order and checksum.");welcome()} else open(data)
            }
        }
    }
    private fun showPhrase(data:ByteArray,creating:Boolean) {
        val words=recovery.phrase(data).split(" ")
        panel("Recovery phrase","Write these down in numbered order. Store offline. Anyone with these words controls your funds.",
            if(creating)"Verify" else "Done",if(creating)"Cancel" else "",words=words,cancel={data.fill(0);welcome()}){
            if(!creating) data.fill(0) else {
                val positions=(1..24).shuffled(java.security.SecureRandom()).take(3).sorted()
                val fields=positions.map{field("Word "+it)}
                panel("Check your backup","Enter the requested words from your paper copy.","Create","Review",fields,cancel={showPhrase(data,true)}){
                    val correct=positions.indices.all{fields[it].text.toString().trim()==words[positions[it]-1]}
                    fields.forEach{it.text.clear()}
                    if(correct)open(data,checked=true) else {toast("Words did not match.");showPhrase(data,true)}
                }
            }
        }
    }
    fun manage(op:String){
        if(!active || pending || dialog?.isShowing==true)return
        auth("Wallet security",{}) {
            if(!active)return@auth
            if(op=="phrase") {
                val data=runCatching{read()}.getOrElse { toast("Cannot access recovery words.");return@auth }
                if(data.size==32)showPhrase(data,false) else {data.fill(0);toast("Use an encrypted backup for this wallet.")}
            } else if(op=="backup") password(null)
        }
    }
    private fun password(file:ByteArray?) {
        val exportingNow=file==null
        val first=field("Backup password")
        val second=field("Repeat password")
        panel(if(exportingNow)"Encrypted backup" else "Restore backup",
            if(exportingNow)"Use at least 12 characters. Keep the password separate. Axo cannot reset it. Only keys and the vault address are included." else "Enter the password used when exporting this Axo file.",
            if(exportingNow)"Save file" else "Restore",fields=if(exportingNow)listOf(first,second) else listOf(first),cancel={if(!exists)welcome()}){
            val pass=first.text.toString().toCharArray()
            val valid=pass.size>=12 && (!exportingNow || first.text.toString()==second.text.toString())
            first.text.clear();second.text.clear()
            if(!valid){pass.fill('\u0000');toast("Check password length and confirmation.");password(file);return@panel}
            toast("Processing backup?")
            thread {
                try {
                    if(file==null) {
                        val data=read()
                        val result=try { Backup.pack(data,vault,pass) } finally { data.fill(0) }
                        app.runOnUiThread {
                            if(!active || app.isDestroyed)return@runOnUiThread
                            exporting=result
                            app.startActivityForResult(Intent(Intent.ACTION_CREATE_DOCUMENT)
                                .addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream")
                                .putExtra(Intent.EXTRA_TITLE,"Axo-Testnet.axo"),72)
                        }
                    } else {
                        val (raw,id)=Backup.unpack(file,pass)
                        app.runOnUiThread { if(!app.isDestroyed && !background)open(raw,id) else raw.fill(0) }
                    }
                } catch(_:Exception){app.runOnUiThread { toast("Check your password and backup file.");if(!exists)welcome() }}
                finally {pass.fill('\u0000')}
            }
        }
    }
    fun result(code:Int,uri:Uri?) {
        if(code==71 && !exists) {
            if(uri==null)return welcome()
            try {
                val data=app.contentResolver.openInputStream(uri)!!.use {input->
                    val buf=ByteArray(201)
                    var n=0
                    while(n<buf.size) {
                        val count=input.read(buf,n,buf.size-n)
                        if(count<=0)break
                        n+=count
                    }
                    require(n in 89..200)
                    buf.copyOf(n)
                }
                password(data)
            } catch(_:Exception){toast("Invalid Axo file.");welcome()}
        }
        if(code==72) {
            val data=exporting
            exporting=null
            if(uri!=null && data!=null)try {
                app.contentResolver.openOutputStream(uri,"wt")!!.use{it.write(data)}
                toast("Encrypted backup saved")
            } catch(_:Exception){toast("Could not save backup. Try another location.")}
        }
    }
    fun sign(kind:String,encoded:String) {
        fun finish(sig:String="")=app.web.evaluateJavascript("window.axoSigned?.("+JSONObject.quote(sig)+")",null)
        if(!active || pending || dialog?.isShowing==true || encoded.length>250000)return finish()
        val payment=kind=="payment"
        try {
            require(payment || kind=="fee")
            val raw=encoded.decode()
            val material=read()
            val keys=try{signer(material)}finally{material.fill(0)}
            challenge=null
            val enrolled=enrollment
            val wasmPath=if(enrolled==null)"web/axo.wasm" else "web/hybrid.wasm"
            val review=if(payment)keys.reviewPayment(raw,vault) else
                keys.reviewFee(raw,vault,app.assets.open(wasmPath).use{it.readBytes()},enrolled)
            panel(if(payment)"Authorize payment" else "Sign transaction",review,"Approve",cancel={finish()}){
                auth("Confirm on Stellar Testnet",{finish()}){
                    if(active) {
                        val sig=runCatching{keys.sign(payment,raw).b64()}.getOrDefault("")
                        if(payment && sig.isNotEmpty())challenge=sha(raw)
                        finish(sig)
                    } else finish()
                }
            }
        } catch(_:Exception){toast("Transaction validation failed.");finish()}
    }
}
