package com.drsonet.arot

import android.content.ContentValues
import android.content.Context
import android.graphics.pdf.PdfRenderer
import android.media.MediaScannerConnection
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import android.print.PrintManager
import android.provider.MediaStore
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.widget.Toast
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream

/**
 * Methods the website calls as window.DrsonetAndroid.* (see src/lib/android-bridge.ts).
 * JavaScript calls arrive on a background thread; UI work is posted to the main thread.
 */
class AppBridge(private val activity: MainActivity, private val webView: WebView) {
    private val main = Handler(Looper.getMainLooper())
    private var pending: Pair<ByteArray, String>? = null

    @JavascriptInterface
    fun savePdf(base64: String, fileName: String) {
        val bytes = Base64.decode(base64, Base64.DEFAULT)
        main.post { save(bytes, safeName(fileName, "pdf")) }
    }

    @JavascriptInterface
    fun printPdf(base64: String, jobName: String) {
        val bytes = Base64.decode(base64, Base64.DEFAULT)
        main.post {
            val file = File(activity.cacheDir, "print.pdf")
            file.writeBytes(bytes)
            val printManager = activity.getSystemService(Context.PRINT_SERVICE) as PrintManager
            printManager.print(jobName.ifBlank { "চালান" }, PdfFileAdapter(file, jobName), pageAttributes(file))
        }
    }

    /** The page confirmed leaving (e.g. an unsaved chalan): go back, or close the app. */
    @JavascriptInterface
    fun goBack() {
        main.post { activity.goBackOrClose() }
    }

    @JavascriptInterface
    fun printPage(jobName: String) {
        main.post {
            val printManager = activity.getSystemService(Context.PRINT_SERVICE) as PrintManager
            val name = jobName.ifBlank { "মাছের আড়ৎ" }
            printManager.print(name, webView.createPrintDocumentAdapter(name), PrintAttributes.Builder().build())
        }
    }

    /** Reads a blob: URL inside the page and hands its bytes back to [savePdf]. */
    fun saveBlobUrl(url: String) {
        val quoted = url.replace("\\", "\\\\").replace("'", "\\'")
        val js = """
            (async () => {
              const blob = await (await fetch('$quoted')).blob();
              const reader = new FileReader();
              reader.onloadend = () => DrsonetAndroid.savePdf(String(reader.result).split(',')[1], 'download-' + Date.now() + '.pdf');
              reader.readAsDataURL(blob);
            })();
        """.trimIndent()
        main.post { webView.evaluateJavascript(js, null) }
    }

    fun onStoragePermission(granted: Boolean) {
        val (bytes, name) = pending ?: return
        pending = null
        if (granted) writeLegacy(bytes, name)
        else toast("অনুমতি না দেওয়ায় ফাইল সেভ হয়নি")
    }

    private fun save(bytes: ByteArray, name: String) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val values = ContentValues().apply {
                    put(MediaStore.MediaColumns.DISPLAY_NAME, name)
                    put(MediaStore.MediaColumns.MIME_TYPE, "application/pdf")
                    put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                }
                val resolver = activity.contentResolver
                val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    ?: throw IllegalStateException("Download ফোল্ডার পাওয়া যায়নি")
                (resolver.openOutputStream(uri) ?: throw IllegalStateException("ফাইল খোলা যায়নি")).use { it.write(bytes) }
                toast("Download ফোল্ডারে সেভ হয়েছে: $name")
            } else if (activity.hasStoragePermission()) {
                writeLegacy(bytes, name)
            } else {
                pending = bytes to name
                activity.requestStoragePermission()
            }
        } catch (e: Exception) {
            toast("সেভ করা যায়নি: ${e.message}")
        }
    }

    @Suppress("DEPRECATION")
    private fun writeLegacy(bytes: ByteArray, name: String) {
        try {
            val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
            dir.mkdirs()
            val file = File(dir, name)
            file.writeBytes(bytes)
            MediaScannerConnection.scanFile(activity, arrayOf(file.absolutePath), arrayOf("application/pdf"), null)
            toast("Download ফোল্ডারে সেভ হয়েছে: $name")
        } catch (e: Exception) {
            toast("সেভ করা যায়নি: ${e.message}")
        }
    }

    private fun toast(message: String) = Toast.makeText(activity, message, Toast.LENGTH_LONG).show()

    /** Paper size taken from the PDF's first page, so the roll printer gets the chalan's own size. */
    private fun pageAttributes(file: File): PrintAttributes {
        val builder = PrintAttributes.Builder().setMinMargins(PrintAttributes.Margins.NO_MARGINS)
        try {
            ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
                PdfRenderer(fd).use { renderer ->
                    renderer.openPage(0).use { page ->
                        // PDF points (1/72 inch) to mils (1/1000 inch).
                        val widthMils = page.width * 1000 / 72
                        val heightMils = page.height * 1000 / 72
                        builder.setMediaSize(PrintAttributes.MediaSize("drsonet_chalan", "চালান", widthMils, heightMils))
                    }
                }
            }
        } catch (_: Exception) {
            // Unknown size: let the print dialog choose the paper.
        }
        return builder.build()
    }

    private fun safeName(name: String, ext: String): String {
        val cleaned = name.replace(Regex("[\\\\/:*?\"<>|]"), "-").trim().ifBlank { "chalan-${System.currentTimeMillis()}" }
        return if (cleaned.endsWith(".$ext", ignoreCase = true)) cleaned else "$cleaned.$ext"
    }
}

/** Sends an existing PDF file to the printer unchanged. */
private class PdfFileAdapter(private val file: File, private val name: String) : PrintDocumentAdapter() {
    override fun onLayout(
        oldAttributes: PrintAttributes?,
        newAttributes: PrintAttributes,
        cancellationSignal: CancellationSignal?,
        callback: LayoutResultCallback,
        extras: Bundle?,
    ) {
        if (cancellationSignal?.isCanceled == true) {
            callback.onLayoutCancelled()
            return
        }
        val info = PrintDocumentInfo.Builder(name.ifBlank { "chalan" } + ".pdf")
            .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
            .setPageCount(PrintDocumentInfo.PAGE_COUNT_UNKNOWN)
            .build()
        callback.onLayoutFinished(info, oldAttributes != newAttributes)
    }

    override fun onWrite(
        pages: Array<out PageRange>,
        destination: ParcelFileDescriptor,
        cancellationSignal: CancellationSignal?,
        callback: WriteResultCallback,
    ) {
        try {
            FileInputStream(file).use { input ->
                FileOutputStream(destination.fileDescriptor).use { output -> input.copyTo(output) }
            }
            if (cancellationSignal?.isCanceled == true) callback.onWriteCancelled()
            else callback.onWriteFinished(arrayOf(PageRange.ALL_PAGES))
        } catch (e: Exception) {
            callback.onWriteFailed(e.message)
        }
    }
}
