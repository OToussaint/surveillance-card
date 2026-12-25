# Surveillance Card

A Home Assistant dashboard card for monitoring multiple cameras. View camera thumbnails alongside a larger selected view, switch automatically on motion, and optionally control associated lights.

![Latest release](https://img.shields.io/github/v/release/OToussaint/surveillance-card?include_prereleases&color=green&display_name=tag&style=for-the-badge)
![License](https://img.shields.io/github/license/OToussaint/surveillance-card?color=blue&style=for-the-badge)

![Surveillance Card screenshot](surveillancecard.png)

## Features

- Display camera thumbnails on any side of the main view, or hide them.
- Show an image or a live stream for the selected camera.
- Switch to a camera when one of its configured motion entities turns on.
- Rotate automatically between cameras at a configurable interval.
- Control an associated light from a camera thumbnail.
- Download a snapshot or a sequence of snapshots.
- Configure cameras and settings with Home Assistant's visual editor or YAML.

<!-- ha-marketplace:exclude-start -->

## Installation

### Using Marketplace (2026.11+) or HACS (Recommended) ⭐

1. Open **Marketplace** (_Settings > Marketplace_) or **HACS** in Home Assistant
2. Add `https://github.com/OToussaint/surveillance-card` as a dashboard repository.
3. Find and download **Surveillance Card** in HACS.
4. Reload your browser when prompted.

If the card is not available in the card picker, add `/hacsfiles/surveillance-card/surveillance-card.js` as a JavaScript module under **Settings > Dashboards > Resources**, then reload the browser.

<!-- ha-marketplace:exclude-end -->

## Add the card

Add **Surveillance Card** to a dashboard from the card picker, then configure it using the visual editor. A panel view is recommended for the full-size camera layout.

Alternatively, add a manual card with YAML:

```yaml
type: custom:surveillance-card
thumb_position: left
show_light_switch: true
cameras:
  - entity: camera.front_porch
    motion_entity: binary_sensor.front_porch_motion
    light_entity: light.front_porch
  - entity: camera.back_yard
    motion_entity:
      - binary_sensor.back_yard_motion
      - binary_sensor.back_yard_gate
```

In the visual editor, use the camera tabs to add, select, reorder, and remove cameras. Each camera can have an optional light and multiple motion entities. General settings are listed below the camera editor.

## Configuration

### General settings

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `type` | string | Required | Must be `custom:surveillance-card`. |
| `cameras` | list | Required | Camera configurations; see [Camera settings](#camera-settings). |
| `thumb_position` | string | `left` | Thumbnail position: `left`, `right`, `top`, `bottom`, or `none`. |
| `camera_view` | string | `""` | Use `live` for a live stream; the default shows a periodically updated image. Live streaming requires a compatible camera and Home Assistant stream support. |
| `muted` | boolean | `false` | Mute the live stream. |
| `focus_motion` | boolean | `true` | Switch to a camera when a configured motion entity turns on. |
| `show_capture_buttons` | boolean | `true` | Show snapshot and snapshot-sequence controls when supported. |
| `show_light_switch` | boolean | `false` | Show a light control on thumbnails with a configured, available light entity. |
| `thumb_interval` | number | `10` | Thumbnail refresh interval, in seconds. Also controls the interval between snapshots in a sequence. |
| `update_interval` | number | `1` | Main image refresh interval, in seconds. |
| `focus_interval` | number | `0` | Automatic camera rotation interval, in seconds. Values below `10` disable rotation. |
| `recording_duration` | number | `10` | Target duration of a snapshot sequence, in seconds. |

The visual editor sets a minimum of 0.5 seconds for `thumb_interval`, `update_interval`, and `recording_duration`.

### Camera settings

Each entry in `cameras` supports:

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `entity` | string | Required | Camera entity ID, such as `camera.front_porch`. |
| `motion_entity` | string or list | None | One or more entity IDs whose `on` state indicates motion. |
| `light_entity` | string | None | Light entity ID for the thumbnail control. |

Motion entities do not have to be motion sensors: any entity whose `on` state should trigger the camera, such as a door sensor, can be used. To prevent automatic switching while retaining the configured entities, set `focus_motion: false`.

## Using the card

Select a thumbnail to change the main view. Thumbnails expand when hovered or when one of their controls receives keyboard focus. When thumbnails overflow, scroll the thumbnail area using touch, the keyboard, or the mouse wheel; horizontal scrolling can also use Shift and the mouse wheel.

Available light and capture controls appear in a shaded bar at the bottom of each thumbnail. When enabled, a light control appears on thumbnails with an available configured light. Click it to toggle the light, or press and hold for more than 500 ms to open the light's more-info dialog. On devices without touch input, the bar appears on hover or keyboard focus; it remains visible on touch devices.

### Snapshots

The snapshot button downloads one JPG. The record button downloads a **sequence of JPG snapshots**, not an MP4 video, at the `thumb_interval` rate. The sequence can last longer than `recording_duration` because it ends on a snapshot interval. Depending on browser settings, downloading multiple files may require confirmation.

Capture controls are not available in the Home Assistant iOS and Android apps and depend on the browser and device supporting image downloads.

## Attribution and license

This project is based on [custom-cards/surveillance-card](https://github.com/custom-cards/surveillance-card). It is distributed under the [Apache License 2.0](LICENSE).
