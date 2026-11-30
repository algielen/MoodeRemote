package be.algielen.mooderemote.mdnsdiscovery

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import android.os.Handler
import android.os.Looper
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.Collections

/**
 * Browses the LAN with Android NSD (mDNS) for moOde's advertised services
 * (`_http._tcp` / `_moode._tcp`, instance/host name containing "moode") and
 * resolves them to IP addresses. Used by the Settings screen to auto-fill the
 * moOde base URL; the user can always enter the address manually instead.
 */
class MdnsDiscoveryModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MdnsDiscovery")

    AsyncFunction("discoverMoode") { timeoutMs: Int, promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.reject("ERR_NO_CONTEXT", "React context is not available", null)
        return@AsyncFunction
      }
      val nsd = context.getSystemService(Context.NSD_SERVICE) as? NsdManager
      if (nsd == null) {
        promise.reject("ERR_NO_NSD", "NSD (mDNS) service is unavailable on this device", null)
        return@AsyncFunction
      }

      // Receiving multicast packets requires a multicast lock + the
      // CHANGE_WIFI_MULTICAST_STATE permission (declared in app.json).
      val wifi = context.getSystemService(Context.WIFI_SERVICE) as WifiManager
      val multicastLock = wifi.createMulticastLock("mooderemote-mdns").apply {
        setReferenceCounted(true)
        acquire()
      }

      val handler = Handler(Looper.getMainLooper())
      val results = Collections.synchronizedList(mutableListOf<Map<String, Any>>())
      val seen = Collections.synchronizedSet(HashSet<String>())
      var active = true

      var listener: NsdManager.DiscoveryListener? = null

      fun cleanup() {
        if (active) {
          active = false
          try {
            listener?.let { nsd.stopServiceDiscovery(it) }
          } catch (_: Exception) {
          }
          if (multicastLock.isHeld) multicastLock.release()
        }
      }

      listener = object : NsdManager.DiscoveryListener {
        override fun onDiscoveryStarted(serviceType: String) {}
        override fun onDiscoveryStopped(serviceType: String) {}
        override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {
          cleanup()
          promise.reject("ERR_DISCOVERY", "mDNS discovery failed for $serviceType (code $errorCode)", null)
        }

        override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) {}
        override fun onServiceFound(serviceInfo: NsdServiceInfo) {
          val key = serviceInfo.serviceName + "|" + serviceInfo.serviceType
          if (!seen.add(key)) return
          try {
            nsd.resolveService(serviceInfo, object : NsdManager.ResolveListener {
              override fun onResolveFailed(failedServiceInfo: NsdServiceInfo, errorCode: Int) {}
              override fun onServiceResolved(resolved: NsdServiceInfo) {
                val host = resolved.host?.hostAddress ?: return
                val name = resolved.serviceName.lowercase()
                val hostName = resolved.host.hostName.lowercase()
                if (name.contains("moode") || hostName.contains("moode")) {
                  results.add(
                    mapOf(
                      "name" to resolved.serviceName,
                      "host" to host,
                      "port" to resolved.port,
                    ),
                  )
                }
              }
            })
          } catch (_: Exception) {
            // Resolution is best-effort per service.
          }
        }

        override fun onServiceLost(serviceInfo: NsdServiceInfo) {}
      }

      val activeListener = listener ?: run {
        cleanup()
        promise.reject("ERR_DISCOVERY", "Discovery listener was not created", null)
        return@AsyncFunction
      }

      try {
        nsd.discoverServices("_http._tcp.", NsdManager.PROTOCOL_DNS_SD, activeListener)
        nsd.discoverServices("_moode._tcp.", NsdManager.PROTOCOL_DNS_SD, activeListener)
      } catch (e: Exception) {
        cleanup()
        promise.reject("ERR_DISCOVERY", e.message, e)
        return@AsyncFunction
      }

      handler.postDelayed(
        {
          cleanup()
          promise.resolve(results.toList())
        },
        timeoutMs.toLong().coerceAtLeast(500),
      )
    }
  }
}
