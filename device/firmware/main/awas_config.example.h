#pragma once

/* Copy to awas_config.h and fill in. The Mosaico only supports 2.4 GHz Wi-Fi.
 * Networks are tried in order; each has the backend URL (laptop IP, port 3000). */
#define AWAS_NETWORKS { \
    { "VENUE_WIFI",   "VENUE_PASSWORD",   "http://192.168.0.10:3000/api/level" }, \
    { "PHONE_HOTSPOT", "HOTSPOT_PASSWORD", "http://172.20.10.2:3000/api/level" }, \
}

/* How often to send a reading (ms). */
#define AWAS_POST_PERIOD_MS 2000

/* How often to send a camera frame for water-level reading (ms). */
#define AWAS_FRAME_PERIOD_MS 1000

/* Screen rotation: BSP_DISPLAY_ROTATE_0, _90, _180 or _270 (panel + touch). */
#define AWAS_SCREEN_ROTATION BSP_DISPLAY_ROTATE_90
