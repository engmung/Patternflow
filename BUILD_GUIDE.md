# Patternflow v3 -- Build Guide

> **Building a v2.x board?** Use the [v2 build guide](docs/legacy/BUILD_GUIDE_v2.md) instead. v2 and v3 parts are **not** interchangeable.

Build a Patternflow on the v3 board from bare parts. v3.9 is the current revision; a v3.0 board follows the same steps, with its USB-C footprint left unpopulated (see Section 2). Every joint is large through-hole, so no prior soldering experience is needed.

> **Interactive 3D version.** [patternflow.work/guide/build](https://patternflow.work/guide/build) shows the same steps on a 3D v3.9 Patternflow: parts list, soldering order, case assembly, wiring and first power-on. This file is the written reference.

**Estimated build time:** about 1 hour of hands-on work (~30 min soldering + ~30 min assembly), plus ~10 hours of 3D printing. Parts shipping typically takes ~2 weeks, so order parts first.

**What's new in v3** (vs. v2.x):

- **Screw-terminal power.** Strip a USB cable, clamp two wires into `J4`, done. It is the board's only power input (Section 2).
- **No SMD passives.** Every soldered part is through-hole.
- **Snap-fit enclosure.** The back panel clicks shut, wall-mount holes are built in, and the LED matrix needs no bump trimming.
- **Smaller board.** v2.x boards do not fit v3 cases, and vice versa.

## Table of Contents

1. [Bill of Materials](#1-bill-of-materials-bom)
2. [Power Input — Use the Screw Terminal](#2-power-input--use-the-screw-terminal)
3. [Order the PCB](#3-order-the-pcb)
4. [3D Printing](#4-3d-printing)
5. [PCB Assembly](#5-pcb-assembly)
6. [Case Assembly](#6-case-assembly)
7. [Wiring](#7-wiring)
8. [Firmware](#8-firmware)
9. [Final Checks](#9-final-checks)
10. [Known Issues & Design Notes](#10-known-issues--design-notes)

---

## 1. Bill of Materials (BOM)

The source of truth is [`hardware/bom/bom_v3.9.csv`](hardware/bom/bom_v3.9.csv), with every part specified by manufacturer part number. Read the [BOM README](hardware/bom/README.md) for sourcing notes before ordering. Holding a v3.0 board? Use [`bom_v3.0.csv`](hardware/bom/bom_v3.0.csv) and check Section 2.

Budget **US$100–200**. The low end assumes everything goes smoothly: 3D printing filament ~$30, LED matrix panel ~$20, ESP32-S3 ~$13, PCB and remaining parts ~$35. Shipping, minimum order quantities on small parts and a reprint or two usually push the total higher, so treat ~$100 as the minimum.

### On the board

| Ref | Qty | Part | Spec | MPN (Manufacturer) | Notes |
| --- | --- | --- | --- | --- | --- |
| U1 | 1 | ESP32-S3 DevKit | N16R8, 44-pin, 25.4mm row spacing | ESP32-S3-DevKitC-1-N16R8 (Espressif) | AliExpress modules usually work too (see the GPIO0 note, §5). Plugs into sockets, never soldered. |
| — | 2 | Female pin socket | 1×22, 2.54mm | PPPC221LFBN-RC (Sullins) | Soldered into the U1 rows; the DevKit plugs into these. |
| SW1–SW4 | 4 | Rotary encoder w/ switch | EC11, 5-pin, 20mm shaft | PEC11R-4220F-S0024 (Bourns) | Insert from the **back** of the board. Cheap EC11 packs work but fail more often. |
| J1 | 1 | Box header | 2×8, 2.54mm, vertical | 61201621621 (Würth) | HUB75 ribbon from the panel plugs in here. Match silkscreen orientation. |
| J3 | 1 | Screw terminal | 2-pin, 5.0mm | TB002-500-02BE (CUI Devices) | +5V out to the panel. Required on every build. |
| J4 | 1 | Screw terminal | 2-pin, 5.0mm | TB002-500-02BE (CUI Devices) | **Power input** (back of board). Required on every build. |
| C11 | 1 | Electrolytic cap | 1000µF 16V, radial D10×L13 | 16PX1000MEFC10X12.5 (Rubycon) | **Observe polarity.** |

### Off the board

| Qty | Part | Notes |
| --- | --- | --- |
| 1 | LED matrix panel — HUB75, 128×64, P2.5, 320×160mm | **Recommended: [Full color 320×160mm P2.5 HUB75 — AliExpress](https://s.click.aliexpress.com/e/_c3SVdcQr)** (affiliate link that supports Patternflow at no extra cost). Its mounting-screw positions match the case, and it ships with the ribbon and power cable. Other panels can work, but **the driver IC decides**. Read [LED Panel Compatibility](docs/panel-compatibility.md) and the sourcing notes below before buying one. |
| 6–12 | M4 screw, ~10mm | Sized for the linked panel. All 12 holes is the exact fit; 6 spread across the corners and middle hold it firmly. Using another panel? Buy screws that match its holes and see `for_other_panels/` in Section 4. |
| 1 | Sacrificial USB cable (it gets cut) | Power feed into `J4` |
| 1 | USB power bank, 5V | Must fit the case compartment |

Key sourcing rules (full details in the BOM README):

- **LED matrix panel:** The linked listing is verified and matches the case dimensions. If you buy a different panel, check two things first: (1) its **driver IC** must be supported by the firmware. Read [LED Panel Compatibility](docs/panel-compatibility.md) for working vs. dark ICs, review keywords, a seller question and a listing-check prompt. The IC is rarely listed and *"HUB75E"* alone is not a guarantee. (2) Compare its mounting-hole layout against the case. If it differs, print the adjustable-mount version (Section 4) or adapt `hardware/case/source/`.
- **ESP32-S3:** Espressif is the reference part, though AliExpress modules usually work. If yours hits the cold-boot issue, one 10k resistor fixes it ([#16](https://github.com/engmung/Patternflow/issues/16)).
- **Encoders:** Any 5-pin EC11 with a push switch fits; the cheapest packs fail more often. Reference part: Bourns `PEC11R-4220F-S0024` (20mm shaft; print the matching knob file).

### What you also need (not in BOM)

- 3D printer (256 mm bed or larger, see Section 4)
- White and black PLA filament
- Soldering iron, solder, flux, tweezers
- Wire cutters, Phillips screwdriver, small flathead (screw terminals)
- CA glue (bonding the printed halves, Section 4)
- Putty or baking soda + CA glue (optional seam filling, Section 4)

## 2. Power Input — Use the Screw Terminal

**Power the board through `J4`, the 2-pin screw terminal on the back.** Strip a USB cable and clamp the two power wires in. On a v3.9 board this is the only power connector.

> **Holding a v3.0 board?** It has a USB-C receptacle footprint (`USB1`) and two CC pull-downs (`R1`, `R2`). **Leave all three unpopulated** and power through `J4` instead. Do not buy those parts.
>
> **Why USB-C was removed** ([#221](https://github.com/engmung/Patternflow/issues/221)): a USB-C-powered v3.0 board ran normally with no heat or symptoms for 20–30+ minutes, then suddenly smoked at a connector pin and burned out the receptacle and surrounding power path. Whether that came from a soldering bridge on the tight-pitch pins or the 14-pin THT part's current limit under peak LED load was never settled, so v3.9 dropped the footprint outright.
>
> **The failure is delayed.** Running fine for half an hour does not mean a USB-C joint is safe. Use `J4`.

| | **`J4` screw terminal** |
|---|---|
| Populate | `J4` (2-pin screw terminal, back of board) |
| Power cable | Any USB cable, stripped, wires clamped in (Section 7) |
| Difficulty | Screwdriver only, no extra soldering |

<img src="docs/build-guide/images/v3/16_power_path_compare.jpg" width="85%">

***Build the board on the left.*** `J4` carries the screw terminal. On the right is a v3.0 board with the retired USB-C receptacle and CC pull-downs populated (circled). v3.9 has no footprint for them.

## 3. Order the PCB

The fastest option is the **PCBWay shared project** (no Gerber upload needed, and ordering through it supports Patternflow):

<a href="https://www.pcbway.com/project/shareproject/Patternflow_An_LED_synthesizer_776d796c.html"><img src="https://www.pcbway.com/project/img/images/frompcbway-1220.png" alt="PCB from PCBWay" /></a>

Any PCB fab works: upload **`hardware/pcb/gerber/patternflow_v3.9_gerber.zip`** (JLCPCB is usually the cheapest), or open the KiCad source in `hardware/pcb/kicad/`.

> **v3.x only.** Do not order v2.1 for this guide. The v2.1 board is a different size and will not fit v3 cases. Files in `hardware/pcb/gerber/experiment/` are unverified.

## 4. 3D Printing

> **No 3D printer?** The case can be laser-cut instead: [Simone Majocchi's laser-cut case](hardware/case/remixes/simonepda-lasercut/README.md) is a community remix cut from acrylic or MDF sheet. Its README replaces this section and Section 6; the rest of the guide stays the same.

> **Another printed case:** [Besoiobiy's printed case](hardware/case/remixes/besoiobiy-printed/README.md) is a community remix in glued halves with screwed-on covers, bolting the panel through the case into M3 sockets. Check your panel against its README first. It replaces this section and Section 6, and sets the order for Sections 7 to 9 because the panel is wired before the covers go on.

**Bambu / MakerWorld users:** tuned print profiles are on **[MakerWorld](https://makerworld.com/ko/models/3072492-patternflow-open-source-led-synthesizer-case#profileId-3459015)**, and the same 4-plate project is in the repo at [`hardware/case/bed_256mm/patternflow_v3.3mf`](hardware/case/bed_256mm/patternflow_v3.3mf). If you slice manually, case folders are grouped by **printer bed size** in [`hardware/case/`](hardware/case/):

| Your printer bed | Print | Notes |
|---|---|---|
| **256 mm** (P1S / X1C / A1 class) | `bed_256mm/encloser.stl` | Body frame (panel-mounting tabs built in), back panels and covers in one STL. **White PLA.** ~10 h total. |
| **~330 mm+** (H2S class) | `bed_330mm/encloser.stl` | One-piece body (panel-mounting tabs built in) and closing part in one STL, no bonding needed. **White PLA.** Adds a USB pass-through to the DevKit and a cable exit slot for wired MIDI/OSC and flashing only, **not power** (always power through `J4`, Section 2). |
| **Everyone** | `knobs/knobs_20mm.stl` | Required for every build. All four knobs on one plate as a separate print job in **black PLA** (use `knobs_15mm.stl` for 15 mm encoder shafts). |

Print the body in white PLA and the knobs in black PLA as separate jobs so you don't need mid-print color changes.

> **Using a different LED panel than the BOM link?** Mounting-hole positions vary by supplier. Print `bed_256mm/for_other_panels/divided_v3_part1..5.stl` instead; its LED mount adjusts to different bolt layouts ([#169](https://github.com/engmung/Patternflow/issues/169)). Still verify the fit against your panel before printing.

### Print settings

- Nozzle 0.4 mm, layer height 0.2 mm, standard supports (not tree), brim off, aux fan ~20% (Bambu P1S default profile works as-is)

<img src="docs/build-guide/images/v3/01_printing.jpg" width="38%"> <img src="docs/build-guide/images/v3/02_printed_parts.jpg" width="58%">

*Left: `encloser.stl` on a P1S bed. Right: all parts from the print (body frame with panel-mounting tabs, back panels and covers).*

### Bond the printed halves right after printing

The 256 mm print splits the **enclosure frame** and the **back panel** into upper and lower halves. As soon as they come off the bed, glue each pair with CA glue and hold them with masking tape while curing (left). Backlit (right), a bonded seam shows a hairline gap. That is normal, and putty or baking soda + CA glue fills it:

<img src="docs/build-guide/images/v3/03_glue_mount.jpg" width="42%"> <img src="docs/build-guide/images/v3/04_seam_gap.jpg" width="42%">

Let the glue cure while you solder the PCB in Section 5.

## 5. PCB Assembly

### Video: full soldering walkthrough

The entire PCB assembly and soldering order are covered in one YouTube video:

[![▶ YouTube — Patternflow v3.0 PCB soldering, full walkthrough](https://img.youtube.com/vi/NZCjMBCsDAc/maxresdefault.jpg)](https://youtu.be/NZCjMBCsDAc)

**[▶ Watch on YouTube — Patternflow v3.0 PCB soldering walkthrough](https://youtu.be/NZCjMBCsDAc)**

All parts are through-hole, and the video follows the full build order.

> **Filmed on a v3.0 board: skip the USB-C segment (11:00–15:18).** v3.9 has no `USB1` footprint, so that step does not exist on your board. On a v3.0 board, leave `USB1`, `R1` and `R2` unpopulated (Section 2).
>
> Below is why that footprint was removed ([#221](https://github.com/engmung/Patternflow/issues/221)): the pin pitch is tight enough that a bridge is easy to create and hard to spot.
>
> | Bridge shorting +5 V to ground | Clean joint |
> |---|---|
> | <img src="docs/build-guide/images/v3/06_usbc_bad.jpg" width="100%"> | <img src="docs/build-guide/images/v3/07_usbc_good.jpg" width="100%"> |

<details>
<summary><b>ESP32 pin reference</b> (44-pin map for debugging and derivative designs; not needed for a standard build)</summary>

Extracted from the v3.0 netlist (identical functions to v2.x; the same firmware runs on both):

| # | Pin | Function | | # | Pin | Function |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 3V3 | +3.3V supply | | 23 | GND | GND |
| 2 | 3V3 | NC | | 24 | TX | NC |
| 3 | RST | NC | | 25 | RX | NC |
| 4 | IO4 | ENC1_A | | 26 | IO1 | ENC4_SW |
| 5 | IO5 | ENC2_A | | 27 | IO2 | HUB_CLK |
| 6 | IO6 | ENC3_A | | 28 | IO42 | HUB_R1 |
| 7 | IO7 | ENC4_A | | 29 | IO41 | HUB_G1 |
| 8 | IO15 | ENC2_SW | | 30 | IO40 | HUB_B1 |
| 9 | IO16 | ENC3_B | | 31 | IO39 | HUB_G2 |
| 10 | IO17 | ENC3_SW | | 32 | IO38 | HUB_R2 |
| 11 | IO18 | ENC4_B | | 33 | IO37 | NC (PSRAM internal) |
| 12 | IO8 | ENC1_B | | 34 | IO36 | NC (PSRAM internal) |
| 13 | IO3 | NC | | 35 | IO35 | NC (PSRAM internal) |
| 14 | IO46 | HUB_A | | 36 | IO0 | NC (boot strap, see note) |
| 15 | IO9 | ENC1_SW | | 37 | IO45 | NC |
| 16 | IO10 | ENC2_B | | 38 | IO48 | HUB_C |
| 17 | IO11 | HUB_B | | 39 | IO47 | HUB_LAT |
| 18 | IO12 | HUB_D | | 40 | IO21 | HUB_E |
| 19 | IO13 | HUB_B2 | | 41 | IO20 | NC |
| 20 | IO14 | HUB_OE | | 42 | IO19 | NC |
| 21 | 5V | +5V input | | 43 | GND | GND |
| 22 | GND | GND | | 44 | GND | GND |

</details>

> **GPIO0 / cold-boot note.** The v3 board leaves GPIO0 unconnected (no pullup pad). Most modules boot reliably this way, but some lock up on cold boot from the floating strap pin ([#16](https://github.com/engmung/Patternflow/issues/16)). If yours consistently requires a RESET press after power-on, add the on-module 10k GPIO0→3.3V resistor photographed in that issue.

## 6. Case Assembly

### Video: case assembly and first power-on

Sections 6, 7 and 9 are shown together in one YouTube video:

[![▶ YouTube — Patternflow v3.0 enclosure assembly & first power-on](https://img.youtube.com/vi/J9C9bZgkNKs/maxresdefault.jpg)](https://youtu.be/J9C9bZgkNKs)

**[▶ Watch on YouTube — Patternflow v3.0 assembly & first power-on](https://youtu.be/J9C9bZgkNKs)**

> Printed the **330 mm one-piece body**? Every step below is identical; you only skipped bonding the halves in Section 4.

1. **Seat the LED panel from the front with `HUB-75E IN` toward the top**, where the ribbon reaches `J1`. Clearance is very tight; work the panel in slowly so the frame doesn't crack.
2. **Screw the panel to the mounting tabs from behind.** On the standard print, the tabs are part of the frame and line up with the BOM-linked panel's holes. If you printed `for_other_panels/` (Section 4), align its separate adjustable mount to your panel first, then fasten.
3. **Seat the board in its bay and tighten the encoder nuts from the front** using a wrench or pliers. The nuts lock the board against the front face.

### Finishing touches

- The power bank slides into the compartment behind the board bay.
- Press the four black knobs onto the encoder shafts **last**, after the Section 9 checks pass.

## 7. Wiring

1. Connect the HUB75 ribbon from `J1` to the panel's `IN` connector.
2. Wire `J3` to the panel's power cable (+5V / GND; double-check polarity). Shown at **06:57** in the [assembly video](https://youtu.be/J9C9bZgkNKs).
3. Wire the stripped USB power cable into `J4` (red = +5V, black = GND). Follow this order so you aren't threading wires with the board in the way:

   1. Cut the USB cable and strip only the power wires (red = +5 V, black = GND; ignore the data wires).
   2. Thread the cable through the enclosure's small cable hole first, before attaching it to the board.
   3. Clamp the stripped wires into `J4`, tighten the screws, and gently tug each wire to confirm it holds.
   4. Fit the board into the enclosure.

   <img src="docs/build-guide/images/v3/17_screw_terminal_wiring.jpg" width="45%">

   *Cable routed through the hole, wires clamped into `J4`, board ready to seat.*
4. **Leave the ESP32 DevKit out of its sockets for now.** Flash it off the board first (§8.1), then seat it with the power bank unplugged.

## 8. Firmware

Flash the ESP32-S3 **off the board** once. After that, patterns and firmware updates install over Wi-Fi. If you already seated it, lift it straight out of the sockets first. **One firmware image runs on every board revision** (v2.x and v3.x share the same pin map).

### 8.1 Browser flash (recommended)

Requires desktop **Chrome or Edge** (Web Serial; Firefox and Safari do not support it). Steps 1–6 match the Play guide's [Flash chapter](https://patternflow.work/guide/play#flash) and step 7 matches its [Patterns chapter](https://patternflow.work/guide/play#patterns).

> **Interactive version.** [patternflow.work/guide/play](https://patternflow.work/guide/play) walks through the same flashing, Wi-Fi and Basics pack steps in 3D.

> **Use the LEFT USB-C port** (your left when both ports face you, labeled `USB`). That is the ESP32-S3's native USB port, which Web Serial and Improv talk to directly. The right-hand port goes through a separate UART bridge for Arduino IDE (§8.2); the browser flasher may write through it, but the Wi-Fi setup prompt never appears there.

1. **Connect the module on its own.** Hold it antenna up, ports toward you, and plug its **left port** into your computer with a USB-C **data cable** (charge-only cables will not enumerate).
2. **Enter download mode before clicking anything in the browser.** Hold **BOOT**, tap **RST** (or **EN** on some modules), then release **BOOT**.

   Download mode erases existing patterns and saved Wi-Fi credentials, which is fine on a new build. To update an existing Patternflow without losing anything, use its web console's **Update** page over Wi-Fi.
3. **Flash.** Open **[patternflow.work](https://patternflow.work)**, go to the **Pattern** tab, find **Got the hardware?** and click **Flash Patternflow** (the same button is in the Play guide). Pick the `USB JTAG/serial debug unit (COMx)` port and install (~2 minutes). If no port appears, repeat BOOT + RST and try again.
4. **Set up Wi-Fi over USB (optional).** You don't have to set up Wi-Fi over USB: you can skip straight to step 5 and connect from your phone via the panel's K2 hotspot in step 6 instead, which many people find easier.

   To set it up over USB now: after download mode, the installer usually finishes without a Wi-Fi prompt because the module hasn't booted into Patternflow yet. Close the dialog, press **RST** once, click **Flash Patternflow** again and select the same port. Pick **Connect to Wi-Fi**, wait for the short scan (blank by design), and enter your **2.4 GHz** SSID (case-sensitive) and password. ESP32-S3 does not support 5 GHz. If the menu still doesn't appear or won't connect, skip ahead to step 5 and use the K2 hotspot instead.
5. **Seat the module and power on.** Unplug the USB cable. With the power bank disconnected, press the module into the sockets with its USB-C ports facing the board's `USB` mark and all 44 pins aligned. Plug the `J4` lead into the power bank (never the module's USB ports, Section 2). Within 1–2 seconds the panel lights with **Origin**, a red squarish pattern.
6. **Check Wi-Fi or set it up via hotspot (K2).** Wait ~15 seconds after power-on, then hold **K2** (top-left knob) for one second. If it shows `CONNECTED` and an IP address, skip ahead.

   If you skipped USB Wi-Fi or it didn't connect, the panel shows `HOTSPOT` and a name like `patternflow-a1b2`. Join that network from a phone or laptop (password: `patternflow`) and open `http://192.168.4.1/`. Keep the connection even when your phone warns there is no internet. On the **Wi-Fi** page, pick your 2.4 GHz network, enter the password and save; the panel displays `JOINED` and its new IP (or why it failed). If neither status appears yet, wait a few seconds and hold K2 again.
7. **Install the Basics pattern pack.** The firmware ships with **Origin only** so patterns live on flash storage instead of consuming firmware space.

   Back on your own Wi-Fi, open **[the decks shelf](https://community.patternflow.work/community/decks)** and click **Install to my board** on **Basics** (33 patterns, one click, no account). Your browser downloads the pack and pushes it over local Wi-Fi. On a freshly flashed board, click **Format storage** when prompted; installation starts automatically afterward. On Android, where `patternflow.local` does not resolve, enter the board's IP address (hold **K2**) in the **Device address** field.

> **One pattern after flashing is normal.** Previously 34 patterns were compiled into the firmware. Moving them to storage lets you add and remove patterns without reflashing.

> **Still no port in the list?** Re-enter download mode (step 2). If nothing appears, swap to a data-capable USB-C cable. **No driver is needed on the left port**; CP2102 and CH34x links in the flasher dialog do not apply to native ESP32-S3 USB.
>
> Updating a module that already runs Patternflow over USB? Skip download mode. Plug it in normally (or tap **RST** alone) and the flasher updates it in place without wiping patterns or Wi-Fi.

> **Changing Wi-Fi later.** Saved networks persist across reboots (up to five networks, tried most-recent first). Manage them on the console's **Wi-Fi** page (`patternflow.local` or the board's IP). When none are in range, the panel opens its `patternflow-xxxx` hotspot again as in step 6 (supported on all flasher and edition builds; older clock and MIDI try-out images do not have it). Hotspot mode (`auto`, `always`, `off`) and password live on the same page. A normal Arduino IDE upload keeps saved networks; **Tools → *Erase All Flash Before Sketch Upload*** clears them.

<img src="docs/build-guide/images/web_flash.jpg" width="33%"> <img src="docs/build-guide/images/esp32_insert.jpg" width="33%">

*Photos from the v2 guide; the flashing flow is identical on v3.*

### 8.2 Arduino IDE (custom builds)

> **Use the RIGHT USB-C port** for Arduino IDE (`UART`/`COM`, on your right when ports face you). That connects through the USB-to-UART bridge; the left native `USB` port is for the browser flasher (§8.1).

- Board settings: *ESP32S3 Dev Module*, PSRAM: *OPI PSRAM*, Flash: *16MB*, USB CDC On Boot: *Enabled* (full setup in [`firmware/README.md`](firmware/README.md)). Keeping CDC On Boot enabled keeps the browser flasher's Wi-Fi setup on the left `USB` port; disabling it moves that step to the right port.
- Using a different panel than the BOM link? Try stock firmware first (`PANEL_STANDARD` covers most panels, including FM6124). Only if the panel stays completely dark, change `PANEL_PROFILE` in `config.h` (`PANEL_HIGHREFRESH`, `PANEL_FM6124`, `PANEL_ICN2038S`, `PANEL_MBI5124`, `PANEL_DP3246`). See [docs/panel-compatibility.md](docs/panel-compatibility.md).
- To wipe stored Wi-Fi credentials, enable **Tools → Erase All Flash Before Sketch Upload** before uploading.
- **ArduinoOTA** works over Wi-Fi after first join, though the browser flasher and wired upload are the primary paths.

### Want OSC / MIDI / Ableton control? Install the Audio edition

OSC, network MIDI and audio-react ship in the **Audio** edition. Open [patternflow.work/editions](https://patternflow.work/editions) and install Audio over Wi-Fi from your browser while keeping your patterns and settings (no rebuild, secrets file or cable needed). The [Ableton bridge](integrations/ableton/) and [MIDI walk-through](docs/midi-ableton.md) start from there. For custom feature builds, see [docs/EDITIONS.md](docs/EDITIONS.md).

## 9. Final Checks

1. Slide the power bank into its compartment and connect the `J4` lead.
2. Confirm the panel lights with Origin within 1–2 seconds.
3. Turn all four knobs and confirm each changes the pattern.
4. Click each encoder once. Long-press **K4** (~1s) to open pattern select, rotate to browse, long-press again to exit.
5. Test the other long-press screens: **K1** for global brightness, **K2** for NETWORK (Wi-Fi status and IP), **K3** for knob numbers.
6. Power-cycle once and confirm it boots cleanly without pressing RESET (see the GPIO0 note in Section 5 if it doesn't).
7. **Close the back panel:** hook the right edge in first, then press along the snap-fit until it clicks shut (**09:11** in the [assembly video](https://youtu.be/J9C9bZgkNKs)). Press the four knobs onto the shafts last. If a knob feels loose, wrap a small strip of tape around the shaft first.

## 10. Known Issues & Design Notes

- **Tight LED panel fit / bonded-seam gaps:** see the Section 4 bonding notes and Section 6 ([#169](https://github.com/engmung/Patternflow/issues/169)).
- **USB-C power input removed in v3.9:** retired after a delayed connector-pin burnout on a USB-C-powered v3.0 board ([#221](https://github.com/engmung/Patternflow/issues/221); full details in Section 2). Every build powers through `J4`; on v3.0 boards, leave `USB1`, `R1` and `R2` unpopulated.
- **C11 (1000µF bulk cap) retained:** stabilizes the boot transient on power-bank power. If designing a desktop-USB derivative, drop it to ≤50µF.
- **GPIO0 left floating by design:** most modules boot fine without a pullup; if yours needs RESET on cold boot, add one 10k resistor (Section 5 note, [#16](https://github.com/engmung/Patternflow/issues/16)).
- **Encoder direction is configurable in firmware:** defaults match Bourns PEC11R. If your encoders turn backwards or skip two steps per click, adjust per knob on `/knobs` without rebuilding (`INVERT_ENCODER` in `config.h` is only the compile-time default).
- **No LED-matrix bump trimming:** the v3 enclosure recesses the panel's two alignment bumps, removing the old nipper step ([#19](https://github.com/engmung/Patternflow/issues/19)), and adds a snap-fit back panel and two wall-mount holes.

---

Once the hardware works, see the **[Pattern Guide](PATTERN_GUIDE.md)** for adding community patterns over Wi-Fi, building your own in Pattern Lab and sharing them back. For low-level pattern code, see [`firmware/CUSTOM_PATTERNS.md`](firmware/CUSTOM_PATTERNS.md).

*Licenses: firmware & web MIT; hardware & designs CC-BY-SA 4.0.*
