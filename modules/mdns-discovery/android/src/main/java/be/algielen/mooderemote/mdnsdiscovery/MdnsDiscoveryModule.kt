package be.algielen.mooderemote.mdnsdiscovery

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.net.DatagramPacket
import java.net.InetAddress
import java.net.MulticastSocket
import java.net.SocketTimeoutException
import java.util.Collections

/**
 * LAN discovery and mDNS name resolution for moOde.
 *
 * - `discoverMoode` browses with Android NSD (mDNS) for moOde's advertised services
 *   (`_http._tcp` / `_moode._tcp`, instance/host name containing "moode") and resolves
 *   them to IP addresses. Used by the Settings screen to auto-fill the base URL.
 * - `resolveHost` resolves a hostname to an IP. `.local` names are answered with a raw
 *   mDNS A query (the same mechanism browsers use; Android's InetAddress usually cannot
 *   resolve them), other names go through the system resolver.
 *
 * Both need the CHANGE_WIFI_MULTICAST_STATE permission (multicast lock) declared in the
 * manifest; on Android 13+ NSD/mDNS additionally needs the NEARBY_WIFI_DEVICES runtime
 * permission, which the JS side requests before calling in.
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
      logPermissions(context)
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
      }
      try {
        multicastLock.acquire()
        Log.d(TAG, "discoverMoode: multicast lock acquired")
      } catch (e: Exception) {
        Log.e(TAG, "discoverMoode: multicast lock acquire failed: ${e.message}")
        promise.reject(
          "ERR_MULTICAST_LOCK",
          "Could not acquire the multicast lock (CHANGE_WIFI_MULTICAST_STATE missing?): ${e.message}",
          e,
        )
        return@AsyncFunction
      }

      val handler = Handler(Looper.getMainLooper())
      val results = Collections.synchronizedList(mutableListOf<Map<String, Any>>())
      val seen = Collections.synchronizedSet(HashSet<String>())
      val listeners = Collections.synchronizedList(mutableListOf<NsdManager.DiscoveryListener>())
      var active = true

      fun cleanup() {
        if (active) {
          active = false
          for (l in listeners.toList()) {
            try {
              nsd.stopServiceDiscovery(l)
            } catch (_: Exception) {
            }
          }
          if (multicastLock.isHeld) multicastLock.release()
        }
      }

      // One listener per service type: NsdManager rejects a listener that is already
      // registered ("listener already in use").
      fun makeListener(): NsdManager.DiscoveryListener =
        object : NsdManager.DiscoveryListener {
          override fun onDiscoveryStarted(serviceType: String) {
            Log.d(TAG, "discoverMoode: discovery started for $serviceType")
          }
          override fun onDiscoveryStopped(serviceType: String) {}
          override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {
            // One type failing (e.g. not registered) must not kill the others.
            Log.e(TAG, "discoverMoode: start failed for $serviceType, code $errorCode")
          }

          override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) {}
          override fun onServiceFound(serviceInfo: NsdServiceInfo) {
            val key = serviceInfo.serviceName + "|" + serviceInfo.serviceType
            if (!seen.add(key)) return
            Log.d(TAG, "discoverMoode: found ${serviceInfo.serviceName} (${serviceInfo.serviceType})")
            try {
              nsd.resolveService(serviceInfo, object : NsdManager.ResolveListener {
                override fun onResolveFailed(failedServiceInfo: NsdServiceInfo, errorCode: Int) {
                  Log.w(TAG, "discoverMoode: resolve failed for ${failedServiceInfo.serviceName}, code $errorCode")
                }
                override fun onServiceResolved(resolved: NsdServiceInfo) {
                  val host = resolved.host?.hostAddress
                  val name = resolved.serviceName.lowercase()
                  val hostName = resolved.host?.hostName?.lowercase() ?: ""
                  Log.d(TAG, "discoverMoode: resolved ${resolved.serviceName} -> $host:$resolved.port (hostName=$hostName)")
                  if (host != null && (name.contains("moode") || hostName.contains("moode"))) {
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
            } catch (e: Exception) {
              Log.w(TAG, "discoverMoode: resolveService threw for ${serviceInfo.serviceName}: ${e.message}")
            }
          }

          override fun onServiceLost(serviceInfo: NsdServiceInfo) {}
        }

      var started = 0
      for (serviceType in listOf("_http._tcp.", "_moode._tcp.")) {
        try {
          val listener = makeListener()
          listeners.add(listener)
          nsd.discoverServices(serviceType, NsdManager.PROTOCOL_DNS_SD, listener)
          started++
        } catch (e: Exception) {
          Log.e(TAG, "discoverMoode: discoverServices threw for $serviceType: ${e.message}")
        }
      }
      if (started == 0) {
        cleanup()
        promise.reject("ERR_DISCOVERY", "mDNS discovery could not be started (permission missing?)", null)
        return@AsyncFunction
      }

      handler.postDelayed(
        {
          cleanup()
          Log.d(TAG, "discoverMoode: done, ${results.size} moOde candidate(s)")
          promise.resolve(results.toList())
        },
        timeoutMs.toLong().coerceAtLeast(500),
      )
    }

    AsyncFunction("resolveHost") { rawHost: String, timeoutMs: Int, promise: Promise ->
      val host = rawHost.trim().trimEnd('.')
      if (host.isEmpty()) {
        promise.resolve(null)
        return@AsyncFunction
      }
      val context = appContext.reactContext
      val isLocal = host.lowercase().endsWith(".local")
      if (isLocal && context != null) {
        logPermissions(context)
        // Raw mDNS A query — same mechanism browsers use for .local names. Needs the
        // multicast lock (and NEARBY_WIFI_DEVICES on API 33+), which we hold here.
        val wifi = context.getSystemService(Context.WIFI_SERVICE) as WifiManager
        val lock = wifi.createMulticastLock("mooderemote-mdns-resolve").apply {
          setReferenceCounted(true)
        }
        try {
          lock.acquire()
        } catch (e: Exception) {
          Log.e(TAG, "resolveHost: multicast lock acquire failed: ${e.message}")
          promise.resolve(null)
          return@AsyncFunction
        }
        try {
          val ip = mdnsQueryA(host, timeoutMs.coerceIn(500, 15000))
          Log.d(TAG, "resolveHost: $host -> $ip (mDNS)")
          promise.resolve(ip)
          return@AsyncFunction
        } catch (e: Exception) {
          Log.e(TAG, "resolveHost: mDNS query failed for $host: ${e.message}")
        } finally {
          if (lock.isHeld) lock.release()
        }
      }
      // Fallback (also the only path for non-.local names): the system resolver.
      try {
        val addr = InetAddress.getByName(host).hostAddress
        Log.d(TAG, "resolveHost: $host -> $addr (system resolver)")
        promise.resolve(addr)
      } catch (e: Exception) {
        Log.d(TAG, "resolveHost: system resolver failed for $host: ${e.message}")
        promise.resolve(null)
      }
    }
  }

  private fun logPermissions(context: Context) {
    val pm = context.packageManager
    val pkg = context.packageName
    val multicast = pm.checkPermission(Manifest.permission.CHANGE_WIFI_MULTICAST_STATE, pkg)
    val nearby = if (Build.VERSION.SDK_INT >= 33) {
      pm.checkPermission(Manifest.permission.NEARBY_WIFI_DEVICES, pkg)
    } else {
      PackageManager.PERMISSION_GRANTED
    }
    Log.d(
      TAG,
      "permissions (sdk ${Build.VERSION.SDK_INT}): CHANGE_WIFI_MULTICAST_STATE=$multicast, NEARBY_WIFI_DEVICES=$nearby",
    )
  }

  companion object {
    private const val TAG = "MoodeMdns"

    /** Sends an mDNS A query for [name] to 224.0.0.251:5353 and returns the first matching IPv4. */
    private fun mdnsQueryA(name: String, timeoutMs: Int): String? {
      val group = InetAddress.getByName("224.0.0.251")
      val socket = MulticastSocket(0)
      try {
        socket.soTimeout = 200
        socket.timeToLive = 255
        val query = buildMdnsQuery(name)
        val out = DatagramPacket(query, query.size, group, 5353)
        val deadline = System.currentTimeMillis() + timeoutMs
        var nextSendAt = 0L
        var sent = 0
        val buf = ByteArray(2048)
        while (System.currentTimeMillis() < deadline) {
          val now = System.currentTimeMillis()
          if (sent < 3 && now >= nextSendAt) {
            socket.send(out)
            sent++
            nextSendAt = now + 500
            Log.d(TAG, "mdnsQueryA: sent query #$sent for $name")
          }
          try {
            val resp = DatagramPacket(buf, buf.size)
            socket.receive(resp)
            val ip = extractARecord(buf, resp.length, name)
            if (ip != null) return ip
          } catch (_: SocketTimeoutException) {
            // keep waiting until the deadline
          }
        }
        return null
      } finally {
        socket.close()
      }
    }

    private fun buildMdnsQuery(name: String): ByteArray {
      val labels = name.split('.').filter { it.isNotEmpty() }
      val qnameLen = labels.sumOf { it.toByteArray(Charsets.UTF_8).size + 1 } + 1
      val out = ByteArray(12 + qnameLen + 4)
      out[5] = 1 // qdcount = 1
      var off = 12
      for (label in labels) {
        val bytes = label.toByteArray(Charsets.UTF_8)
        out[off++] = bytes.size.toByte()
        System.arraycopy(bytes, 0, out, off, bytes.size)
        off += bytes.size
      }
      out[off++] = 0
      out[off++] = 0
      out[off++] = 1 // qtype A
      out[off++] = 0x80.toByte()
      out[off++] = 1 // qclass IN with the QU bit set: answers come unicast to us
      return out
    }

    /** Returns the first A record in [msg] whose owner name matches [wanted], else null. */
    private fun extractARecord(msg: ByteArray, len: Int, wanted: String): String? {
      if (len < 12) return null
      val qd = ((msg[4].toInt() and 0xFF) shl 8) or (msg[5].toInt() and 0xFF)
      val an = ((msg[6].toInt() and 0xFF) shl 8) or (msg[7].toInt() and 0xFF)
      var off = 12
      repeat(qd) {
        if (off >= len) return null
        off = readName(msg, off, len).second + 4
      }
      repeat(an) {
        if (off + 10 > len) return null
        val name = readName(msg, off, len)
        off = name.second
        val type = ((msg[off].toInt() and 0xFF) shl 8) or (msg[off + 1].toInt() and 0xFF)
        val rdLen = ((msg[off + 8].toInt() and 0xFF) shl 8) or (msg[off + 9].toInt() and 0xFF)
        val rdata = off + 10
        if (type == 1 && rdLen == 4 && rdata + 4 <= len && name.first.equals(wanted, ignoreCase = true)) {
          return "${msg[rdata].toInt() and 0xFF}.${msg[rdata + 1].toInt() and 0xFF}." +
            "${msg[rdata + 2].toInt() and 0xFF}.${msg[rdata + 3].toInt() and 0xFF}"
        }
        off = rdata + rdLen
      }
      return null
    }

    /** Reads a (possibly compressed) DNS name at [start]; returns (name, offset after the name). */
    private fun readName(msg: ByteArray, start: Int, len: Int): Pair<String, Int> {
      val sb = StringBuilder()
      var off = start
      var endOff = start
      var jumped = false
      var guard = 0
      while (off < len && guard++ < 64) {
        val l = msg[off].toInt() and 0xFF
        if (l == 0) {
          if (!jumped) endOff = off + 1
          break
        }
        if ((l and 0xC0) == 0xC0) {
          if (off + 1 >= len) break
          val ptr = ((l and 0x3F) shl 8) or (msg[off + 1].toInt() and 0xFF)
          if (!jumped) endOff = off + 2
          jumped = true
          off = ptr
          continue
        }
        if (off + 1 + l > len) break
        if (sb.isNotEmpty()) sb.append('.')
        sb.append(String(msg, off + 1, l, Charsets.UTF_8))
        off += 1 + l
        if (!jumped) endOff = off
      }
      return Pair(sb.toString(), endOff)
    }
  }
}
