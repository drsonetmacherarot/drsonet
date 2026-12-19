package com.drsonet.arot

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.WindowInsets
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast

class MainActivity : Activity() {
    private lateinit var webView: WebView
    private lateinit var bridge: AppBridge
    private val appHost: String? = Uri.parse(BuildConfig.APP_URL).host

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        webView = WebView(this)
        val root = FrameLayout(this)
        root.setBackgroundColor(Color.WHITE)
        root.addView(webView, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        setContentView(root)
        keepClearOfSystemBars(root)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true // keeps the login (stored in localStorage) between launches
            loadWithOverviewMode = true
            useWideViewPort = true
            builtInZoomControls = true
            displayZoomControls = false
            userAgentString = "$userAgentString DrsonetAndroid/${BuildConfig.VERSION_NAME}"
        }

        bridge = AppBridge(this, webView)
        // The website looks for window.DrsonetAndroid (src/lib/android-bridge.ts).
        webView.addJavascriptInterface(bridge, "DrsonetAndroid")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url
                if (uri.scheme == "https" && (uri.host == appHost || uri.host == "www.$appHost")) return false
                openExternally(uri)
                return true
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) view.loadDataWithBaseURL(null, offlinePage(), "text/html", "utf-8", null)
            }
        }

        // Fallback for any blob: download the website starts without the bridge.
        webView.setDownloadListener { url, _, _, _, _ ->
            if (url.startsWith("blob:")) bridge.saveBlobUrl(url)
            else openExternally(Uri.parse(url))
        }

        if (savedInstanceState != null) webView.restoreState(savedInstanceState)
        else webView.loadUrl(BuildConfig.APP_URL)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    @Deprecated("Still called on all supported versions; the app does not opt in to predictive back.")
    override fun onBackPressed() {
        // Ask the page first (window.drsonetHandleBack, src/lib/android-bridge.ts): it closes an
        // open dialog, or asks before leaving an unsaved chalan, and answers true when it did.
        webView.evaluateJavascript(
            "(function(){try{return !!(window.drsonetHandleBack&&window.drsonetHandleBack())}catch(e){return false}})()"
        ) { handled -> if (handled != "true") goBackOrClose() }
    }

    /** One page back, or close the app when the WebView has no earlier page. */
    fun goBackOrClose() {
        if (webView.canGoBack()) webView.goBack() else finish()
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == STORAGE_REQUEST) {
            bridge.onStoragePermission(grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED)
        }
    }

    /** Android 9 and older need runtime permission to write into the Download folder. */
    fun requestStoragePermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            requestPermissions(arrayOf(Manifest.permission.WRITE_EXTERNAL_STORAGE), STORAGE_REQUEST)
        } else {
            bridge.onStoragePermission(true)
        }
    }

    fun hasStoragePermission(): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.M ||
            checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED

    private fun openExternally(uri: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, "এই লিংক খোলার মতো অ্যাপ নেই", Toast.LENGTH_SHORT).show()
        }
    }

    // Apps targeting Android 15 draw behind the status and navigation bars; pad the
    // content so the page (and the keyboard) never hide under them.
    private fun keepClearOfSystemBars(view: View) {
        if (Build.VERSION.SDK_INT < 35) return
        view.setOnApplyWindowInsetsListener { v, insets ->
            val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.ime())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsets.CONSUMED
        }
    }

    private fun offlinePage(): String {
        val url = BuildConfig.APP_URL.replace("\"", "%22")
        return """
            <!doctype html><html lang="bn"><head><meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <style>
              body{font-family:sans-serif;display:flex;min-height:90vh;align-items:center;justify-content:center;text-align:center;color:#0B3C5D;margin:0;padding:24px}
              a{display:inline-block;margin-top:16px;padding:12px 24px;border-radius:10px;background:#0F766E;color:#fff;text-decoration:none;font-size:18px}
            </style></head><body><div>
              <h2>ইন্টারনেট সংযোগ পাওয়া যাচ্ছে না</h2>
              <p>সংযোগ চালু করে আবার চেষ্টা করুন।</p>
              <a href="$url">আবার চেষ্টা করুন</a>
            </div></body></html>
        """.trimIndent()
    }

    companion object {
        const val STORAGE_REQUEST = 41
    }
}
