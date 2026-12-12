package axo

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.*
import android.os.SystemClock
import android.view.View
import android.view.ViewGroup
import app.axo.wallet.R
import kotlin.math.*
import kotlin.random.Random

class LaunchView(context: Context) : View(context) {
    private val start = SystemClock.uptimeMillis()
    private val animated = ValueAnimator.areAnimatorsEnabled()
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val mark = requireNotNull(context.getDrawable(R.drawable.axo_splash))
    private val density = resources.displayMetrics.density
    private val noise = Random(71)
    private val grains = List(1600) {
        floatArrayOf(noise.nextFloat(), noise.nextFloat()+noise.nextFloat()-1,
            noise.nextFloat(), noise.nextFloat())
    }
    private val ink = intArrayOf(0xff1063ff.toInt(),0xff00baff.toInt(),0xff82f5ff.toInt())
    private val font = Typeface.create(Typeface.DEFAULT, 700, false)
    private var glow:Shader? = null
    // 0 centred, 1 raised above a sheet that covers the lower half
    private var lift = 0f

    init {
        setBackgroundColor(0xff07080a.toInt())
        contentDescription="Axo Wallet"
        importantForAccessibility=IMPORTANT_FOR_ACCESSIBILITY_NO
    }

    override fun onSizeChanged(w:Int,h:Int,oldw:Int,oldh:Int) {
        glow=RadialGradient(.57f*w,.98f*h,.78f*w,0x660061ff,0x000067ff,Shader.TileMode.CLAMP)
    }

    override fun onDraw(canvas:Canvas) {
        val t=if(animated)(SystemClock.uptimeMillis()-start)/1000f else 1f
        val progress=1f-(1f-min(1f,t/.65f)).pow(3)
        val w=width.toFloat()
        val h=height.toFloat()
        paint.shader=glow
        paint.alpha=(255*progress).toInt()
        canvas.drawRect(0f,0f,w,h,paint)
        paint.shader=null
        for(g in grains) {
            val x=(g[0]+t*(.028f+.036f*g[2]))%1f
            val band=sin(x*5f+t*.83f+g[2]*.68f)
            val y=.91f+.083f*band+g[1]*(.075f+.052f*g[2])+.10f*(1-progress)
            paint.color=ink[(g[3]*3).toInt()]
            paint.alpha=((1-abs(g[1]))*progress*(80+157*g[2])).toInt()
            canvas.drawCircle(w*x,h*y,density*(.26f+.69f*g[3]),paint)
        }
        canvas.save()
        canvas.translate(w/2,h*(.45f-.17f*lift)+20*density*(1-progress))
        val r=(density*(36+8*progress)).roundToInt()
        mark.setBounds(-r,-r,r,r)
        mark.alpha=(255*progress).toInt()
        mark.draw(canvas)
        paint.color=Color.WHITE
        paint.alpha=(255*((t-.12f)/.42f).coerceIn(0f,1f)).toInt()
        paint.textAlign=Paint.Align.CENTER
        paint.typeface=font
        paint.textSize=30*density
        paint.letterSpacing=-.045f
        canvas.drawText("Axo Wallet",0f,79*density,paint)
        canvas.restore()
        if(animated && t<2.2f)postInvalidateOnAnimation()
    }

    fun raise() {
        if(lift>0f)return
        ValueAnimator.ofFloat(0f,1f).apply {
            duration=if(animated)420 else 0
            interpolator=android.view.animation.PathInterpolator(.2f,.8f,.2f,1f)
            addUpdateListener{lift=it.animatedValue as Float;invalidate()}
        }.start()
    }

    fun dismiss() {
        if(parent==null)return
        animate().alpha(0f).setDuration(if(animated)220 else 0).withEndAction {
            (parent as? ViewGroup)?.removeView(this)
        }.start()
    }
}
