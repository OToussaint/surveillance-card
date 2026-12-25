import {
  css,
  html,
  LitElement,
} from "https://unpkg.com/lit-element@2.3.1/lit-element.js?module";

class SurveillanceCardEditor extends LitElement {
  /**
   * Declare the editor properties supplied by Home Assistant.
   * @returns {Object} LitElement property metadata.
   */
  static get properties() {
    return {
      hass: { type: Object },
      _config: { type: Object },
    };
  }

  /**
   * Initialize an empty editor configuration and bind event handlers.
   */
  constructor() {
    super();
    this._config = { cameras: [] };
    this._valueChanged = this._valueChanged.bind(this);
    this._addCamera = this._addCamera.bind(this);
  }

  /**
   * Load card options and fill in the same defaults used by the card.
   * @param {Object} config Existing Lovelace card configuration.
   */
  setConfig(config) {
    const showLightSwitch = config.show_light_switch === undefined
      ? (config.cameras || []).some((camera) => camera.show_light_switch === true)
      : config.show_light_switch;

    this._config = {
      thumb_interval: 10,
      update_interval: 1,
      focus_interval: 0,
      recording_duration: 10,
      focus_motion: true,
      show_capture_buttons: true,
      show_light_switch: false,
      camera_view: "",
      thumb_position: "left",
      muted: false,
      ...config,
      show_light_switch: showLightSwitch,
      cameras: (config.cameras || []).map((camera) => {
        const cameraConfig = { ...camera };
        delete cameraConfig.show_light_switch;
        return cameraConfig;
      }),
    };
  }

  /**
   * Render the standard options form and editable camera list.
   * @returns {TemplateResult} The editor's Lit template.
   */
  render() {
    if (!this._config) {
      return html``;
    }

    return html`
      <ha-form
        .hass=${this.hass}
        .data=${this._config}
        .schema=${this._schema}
        .computeLabel=${this._computeLabel}
        @value-changed=${this._valueChanged}
      ></ha-form>

      <div class="cameras">
        <h3>Cameras</h3>
        ${this._config.cameras.map((camera, index) => html`
          <div class="camera">
            <ha-entity-picker
              .hass=${this.hass}
              .value=${camera.entity || ""}
              .includeDomains=${["camera"]}
              allow-custom-entity
              @value-changed=${(event) => this._updateCamera(index, "entity", event.detail.value)}
            ></ha-entity-picker>
            <label>
              Light entity (optional)
              <ha-entity-picker
                .hass=${this.hass}
                .value=${camera.light_entity || ""}
                .includeDomains=${["light"]}
                @value-changed=${(event) => this._updateCamera(index, "light_entity", event.detail.value)}
              ></ha-entity-picker>
            </label>
            <ha-form
              .hass=${this.hass}
              .data=${{ motion_entity: this._motionEntitiesValue(camera.motion_entity) }}
              .schema=${this._motionSchema}
              .computeLabel=${this._computeMotionLabel}
              @value-changed=${(event) => this._updateMotionEntities(index, event)}
            ></ha-form>
            <button type="button" @click=${() => this._removeCamera(index)}>Remove camera</button>
          </div>
        `)}
        <button type="button" @click=${this._addCamera}>Add camera</button>
      </div>
    `;
  }

  /**
   * Describe the Home Assistant form controls used for card-level options.
   * @returns {Array<Object>} Selector schema for ha-form.
   */
  get _schema() {
    return [
      { name: "thumb_interval", selector: { number: { min: 0.5, step: 0.5, mode: "box" } } },
      { name: "update_interval", selector: { number: { min: 0.5, step: 0.5, mode: "box" } } },
      { name: "focus_interval", selector: { number: { min: 0, step: 1, mode: "box" } } },
      { name: "recording_duration", selector: { number: { min: 0.5, step: 0.5, mode: "box" } } },
      { name: "focus_motion", selector: { boolean: {} } },
      { name: "show_capture_buttons", selector: { boolean: {} } },
      { name: "show_light_switch", selector: { boolean: {} } },
      {
        name: "camera_view",
        selector: {
          select: {
            options: [
              { value: "", label: "Snapshot" },
              { value: "live", label: "Live stream" },
            ],
            mode: "dropdown",
          },
        },
      },
      {
        name: "thumb_position",
        selector: {
          select: {
            options: ["left", "right", "top", "bottom", "none"],
            mode: "dropdown",
          },
        },
      },
      { name: "muted", selector: { boolean: {} } },
    ];
  }

  get _motionSchema() {
    return [{ name: "motion_entity", selector: { entity: { multiple: true } } }];
  }

  get _computeMotionLabel() {
    return () => "Motion entities (optional)";
  }

  /**
   * Return human-readable labels for the options form.
   * @returns {Function} Label resolver used by ha-form.
   */
  get _computeLabel() {
    return (schema) => ({
      thumb_interval: "Thumbnail update interval (seconds)",
      update_interval: "Main image update interval (seconds)",
      focus_interval: "Automatic camera switch interval (seconds)",
      recording_duration: "Recording duration (seconds)",
      focus_motion: "Switch to a camera when motion is detected",
      show_capture_buttons: "Show snapshot and recording buttons",
      show_light_switch: "Show light switch",
      camera_view: "Camera view",
      thumb_position: "Thumbnail position",
      muted: "Mute live stream",
    }[schema.name] || schema.name);
  }

  /**
   * Merge changes from ha-form into the current card configuration.
   * @param {CustomEvent} event Change event emitted by ha-form.
   */
  _valueChanged(event) {
    event.stopPropagation();
    this._configChanged({ ...this._config, ...event.detail.value });
  }

  /**
   * Update one property on a camera row.
   * @param {number} index Index of the camera to update.
   * @param {string} key Camera property name.
   * @param {*} value New property value.
   */
  _updateCamera(index, key, value) {
    const cameras = this._config.cameras.map((camera, cameraIndex) =>
      cameraIndex === index ? { ...camera, [key]: value } : camera
    );
    this._configChanged({ ...this._config, cameras });
  }

  /**
   * Store selected motion entities in the supported config shape.
   * @param {number} index Index of the camera to update.
   * @param {CustomEvent} event Change event emitted by ha-form.
   */
  _updateMotionEntities(index, event) {
    event.stopPropagation();
    const entities = event.detail.value.motion_entity || [];
    const motionEntity = entities.length > 1 ? entities : entities[0] || undefined;
    this._updateCamera(index, "motion_entity", motionEntity);
  }

  /**
   * Normalize a motion entity value for the multiple-entity selector.
   * @param {string|string[]|undefined} value One motion entity or a list of entities.
   * @returns {string[]} Selected entity IDs.
   */
  _motionEntitiesValue(value) {
    return Array.isArray(value) ? value : value ? [value] : [];
  }

  /**
   * Append a blank camera row to the configuration.
   */
  _addCamera() {
    this._configChanged({
      ...this._config,
      cameras: [...this._config.cameras, { entity: "" }],
    });
  }

  /**
   * Remove a camera row from the configuration.
   * @param {number} index Index of the camera to remove.
   */
  _removeCamera(index) {
    this._configChanged({
      ...this._config,
      cameras: this._config.cameras.filter((_, cameraIndex) => cameraIndex !== index),
    });
  }

  /**
   * Store an updated config and notify Home Assistant's card editor.
   * @param {Object} config Updated Lovelace card configuration.
   */
  _configChanged(config) {
    this._config = config;
    this.dispatchEvent(new CustomEvent("config-changed", {
      detail: { config },
      bubbles: true,
      composed: true,
    }));
  }

  /**
   * Define the spacing and sizing of camera controls in the editor.
   * @returns {CSSResult} LitElement styles applied to the editor shadow root.
   */
  static get styles() {
    return css`
      .camera {
        display: grid;
        gap: 8px;
        margin: 12px 0;
      }

      label {
        display: grid;
        gap: 4px;
      }

      button {
        justify-self: start;
      }
    `;
  }
}

customElements.define("surveillance-card-editor", SurveillanceCardEditor);
