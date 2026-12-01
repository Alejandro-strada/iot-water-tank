# System architecture

**Status:** Stages 0–4 accepted from student reports. Stage 5's first increment is implemented locally; browser configuration and live checks remain pending.

```mermaid
flowchart LR
    A["Water surface"] --> B["HC-SR04"]
    B --> C["ESP32: validation, median, calibration"]
    C --> D["Wi-Fi + verified HTTPS"]
    D --> E["Firebase: latest + history"]
    E --> F["HTML / CSS / JavaScript dashboard"]
    G["Firebase Authentication + access rules"] --> E
    G --> F
```

The ECHO signal reaches GPIO19 through the [voltage divider](wiring.md); GPIO18 triggers the sensor. The ESP32 measures about every 500 ms and uses the current nine-point calibration to estimate volume within a 2 L usable maximum.

## Storage and access

A FreeRTOS task selects the newest valid measurement and uploads at least 20 seconds after its previous completed attempt. The device signs in with a dedicated Firebase Email/Password account. An authenticated multi-path PATCH updates `devices/<device UID>/latest` and appends `history/<measurement epoch ms>` together.

The dashboard signs in with a separate reader account. Rules authorize that reader for the configured device's data without a write grant. Its first increment uses the official Firebase Web SDK's `onValue()` listener on `latest`. Historical charts follow in a later increment.

Public Web app configuration identifies the Firebase project. Account passwords and device credentials stay outside browser source code. See the [cloud guide](cloud.md) and [dashboard guide](../dashboard/README.md).

## Data meaning

- Missing echoes and invalid readings do not become zero liters.
- Height percentage and calibrated volume percentage are separate quantities.
- `measuredAt` is device measurement time; `receivedAt` is Firebase reception time, both UTC epoch milliseconds.
- The dashboard formats timestamps in the computer's time zone and identifies readings older than 60 seconds.
- Browser Firebase connection status describes the browser; recent measurement arrival is separate evidence about the device.
- Offline samples are overwritten, so the firmware does not retain a complete offline history.

Hardware, network, and Firebase operation were reported by the student. Computer-side tests verify calculations and presentation helpers; they do not establish quantitative physical accuracy or independently verify live account access.
