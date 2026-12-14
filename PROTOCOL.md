# DP-L13 protocol

Made by Xiamen Print Future Technology, part of the "LuckPrinter" SDK family. Based on
[atctwo's write-up](https://atctwo.net/posts/2024/07/16/thermal-printer.html) and
[0xMH/fichero-printer](https://github.com/0xMH/fichero-printer) (a related model).

✔ = checked on a Lidl Tronic unit with firmware V3.05. Everything else is taken from those sources.

## Connection

Bluetooth LE name `L13_xxxx_BLE`, no pairing ✔. Service `0000ff00-…`:

| Characteristic | Direction | Use |
|---|---|---|
| `ff02` | to printer | command stream, write without response ✔ |
| `ff01` | from printer | replies ✔ |
| `ff03` | from printer | flow control ✔ |

Services `18f0`, `e7810a71-…` and `49535343-…` are equivalent UARTs. `e7810a71-73ae-499d-8c15-faa9aef0c3f2` is the one being advertised ✔.

### Flow control ✔

Not described in the sources above. Subscribe to `ff03` before writing:

- `02 lo hi`: largest packet, `64 00` = 100 bytes
- `01 n`: n more packets may be sent. The printer grants 4 at the start and returns 1 for each packet it has processed.

Each write costs one credit, whatever its length.

## Commands

| Bytes | Meaning |
|---|---|
| `10 FF 20 F0` / `F1` / `F2` | model / firmware / serial number, ASCII ✔ |
| `10 FF 50 F1` | battery, the last byte is percent ✔ |
| `10 FF 70` | name, MACs, firmware, serial number, battery, separated by `\|` ✔ |
| `10 FF 40` | status bits ✔, see below |
| `10 FF 10 00 n` | darkness 0–2, replies `OK` ✔ |
| `10 FF 13` | auto-off time, one byte, minutes ✔ |
| `10 FF 12 hi lo` | set auto-off time, replies `OK` |
| `10 FF F1 03`, then 12 × `00` | start job ✔ |
| `1D 76 30 00 0C 00 yL yH` + data | raster ✔, see below |
| `1B 4A n` | feed n dots forward ✔ |
| `1F 11 11 n` | feed n dots **backward** ✔, no reply |
| `1D 0C` | go to the next label, replies `OK` when the tape has stopped ✔ |
| `10 FF F1 45` | end job; replies `AA`, but only while the tape is still moving ✔ |

`10 0C`, listed elsewhere as form feed, does not move the tape on this unit ✔.

**Status:** `01` printing ✔, `02` cover open, `04` no paper, `08` low battery, `10` and `40` overheated, `20` charging.
`AA` arrives about 0.6 s before the tape stops ✔, so poll until `01` clears.

**Raster:** 12 bytes per row across the tape (96 dots, 8 dots/mm), uncompressed, most significant bit first, 1 = black.
The first row leaves the printer first. To read left to right, rotate the label so that its right end is row 0 ✔.

## Where the tape stops

Measured with 30 mm labels and a gap of about 7 mm ✔:

- `1D 0C` stops **40 dots (5 mm) before** the edge of the next label, so follow it with `1B 4A 28`.
- The cutter sits about 88 dots (11 mm) past the head. With the next label aligned to the head, the cutter is still over the label just printed.

### A series prints differently from a single label ✔

A label sent while the tape is still warm from the previous one starts about **35 dots (4.4 mm) later** than
the same label sent after a pause. The reason is unknown. It happened to six of the
seven labels printed that way, between 4 and 5.7 mm. With about
1.5 s of rest the shift is gone. So the first label of a job needs `1B 4A 28` after `1D 0C`, the following ones only `1B 4A 05`.

A job therefore looks like this:

1. wait until the tape has rested for 1.7 s since the last job
2. `1F 11 11 24`: pull back the 36 dots the last job pushed out
3. start, raster, then for every further label `1D 0C`, `1B 4A 05`, raster
4. `1D 0C`, `1B 4A 4C` (40 + 36, so that the tape tears about 2 mm behind the label), end

Send the commands of a series without waiting for replies, so that the tape never stops between labels.
Only the last `1D 0C` then answers `OK`.

Once torn off, only those 88 dots of tape remain in front of the head. The driver never pulls back more than 56 dots at once, because the tape could otherwise slip out of the roller.
