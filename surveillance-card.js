import {
  css,
  html,
  LitElement,
} from "https://unpkg.com/lit-element@2.3.1/lit-element.js?module";
import "./surveillance-card-editor.js";

class SurveillanceCard extends LitElement {
  /**
   * Create the visual editor element requested by Home Assistant.
   * @returns {HTMLElement} The registered surveillance-card editor element.
   */
  static getConfigElement() {
    return document.createElement("surveillance-card-editor");
  }

  /**
   * Provide an initial configuration using an available camera, if any.
   * @param {Object} hass Home Assistant frontend instance.
   * @returns {Object} A valid starter card configuration.
   */
  static getStubConfig(hass) {
    const firstCamera = Object.keys(hass.states).find((entityId) => entityId.startsWith("camera."));
    return { cameras: firstCamera ? [{ entity: firstCamera }] : [] };
  }

  /**
   * Render camera thumbnails, capture controls, and the selected camera view.
   * @returns {TemplateResult} The card's Lit template.
   */
  render() {
    if (!this.cameras) {
      return html`<div class="loading">Loading Cameras...</div>`;
    }

    const showCaptureControls = !this.isMobileApp && this.showCaptureButtons;

    return html`
      <div class="container thumbs-${this.thumbPosition}"
        role="region"
        aria-label="Camera views"
        tabindex="${this.thumbPosition === "none" ? "-1" : "0"}">
        <div class="thumbs">
          ${this.cameras.filter((c) => c.access_token).map((camera) => {
              let thumbClass = camera.has_motion ? "thumb motion" : "thumb";
              thumbClass += camera === this.selectedCamera ? " selected" : "";
              const lightState = camera.lightEntity?.startsWith("light.")
                ? this.hass?.states?.[camera.lightEntity]
                : undefined;
              const showLightControl = this.showLightSwitch && lightState;

              return html`
                <div class="camera-thumbnail">
                  <div class="thumbnail-content">
                    <div class="${thumbClass}" @click="${() => this._updateSelectedCamera(camera)}">
                      <img src="${camera.url}" alt="${camera.name}" />
                      ${showCaptureControls || showLightControl ? html`
                        <div class="toolbar" @click="${(event) => event.stopPropagation()}">
                          ${showCaptureControls ? html`
                            <a target="_blank" class="snapshot" href="${camera.url}" download="${camera.name.replace(' ','_')+"_"+ new Date().toISOString()+".jpg"}" aria-label="Download snapshot"><ha-icon icon="mdi:camera" aria-hidden="true"></ha-icon></a>
                            <button type="button" class="record" aria-label="Record snapshots" @click="${(clickEvent) => this._recordSequence(clickEvent)}"><ha-icon icon="mdi:video" aria-hidden="true"></ha-icon></button>
                          ` : ""}
                          ${showLightControl ? html`
                            <button
                              class="light-switch ${lightState.state === "on" ? "on" : ""}"
                              type="button"
                              aria-label="${lightState.state === "on" ? "Turn off light" : "Turn on light"}"
                              title="${lightState.state === "on" ? "Turn off light" : "Turn on light"}"
                              @pointerdown="${(e) => { this._pointerDownTime = e.timeStamp; }}"
                              @pointerup="${(e) => {
                                const duration = e.timeStamp - (this._pointerDownTime || e.timeStamp);
                                this._isLongClick = duration > 500;
                              }}"
                              @click="${(clickEvent) => this._toggleLight(clickEvent, camera.lightEntity, this._isLongClick)}"
                            >
                              <ha-icon icon="mdi:lightbulb" aria-hidden="true"></ha-icon>
                            </button>
                          ` : ""}
                        </div>
                      ` : ""}
                    </div>
                  </div>
                </div>
              `;
            })}
        </div>
        <div class="mainImage">
          ${this.renderMain()}
        </div>
      </div>
    `;
  }

  /**
   * Render the selected camera as a still image or a Home Assistant live stream.
   * @returns {TemplateResult} The main camera view, or an empty template when unavailable.
   */
  renderMain() {
    if (!this.selectedCamera) {
      return html``;
    }

    if (this.liveStream) {
      const cameraObj = this.hass.states[this.selectedCamera.entity];
      if (!cameraObj) {
        return html``;
      }

      return html`
        <ha-camera-stream
          .hass=${this.hass}
          .stateObj="${cameraObj}"
          ${this.muted ? "muted" : ""}
        ></ha-camera-stream>
      `;
    }

    return html`<img src="${this.selectedCamera.stream_url}" alt="${this.selectedCamera.name}" />`;
  }

  /**
   * Declare reactive properties observed by LitElement.
   * @returns {Object} LitElement property metadata.
   */
  static get properties() {
    return {
      hass: { type: Object },
      cameras: { type: Array },
      selectedCamera: { type: Object },
      preview: { type: Boolean, reflect: true },
      layout: { type: String, reflect: true },
      focusOnMotion: { type: Boolean },
      thumbInterval: { type: Number },
      thumbPosition: { type: String },
      muted: { type: Boolean },
      updateInterval: { type: Number },
      recordingDuration: { type: Number },
      showCaptureButtons: { type: Boolean },
      showLightSwitch: { type: Boolean },
      liveStream: { type: Boolean },
      focusInterval: { type: Number }
    };
  }

  /**
   * Return the current Home Assistant frontend instance.
   * @returns {Object} Home Assistant state and service API.
   */
  get hass() {
    return this._hass;
  }

  /**
   * Store Home Assistant state and refresh camera metadata.
   * @param {Object} hass Updated Home Assistant frontend instance.
   */
  set hass(hass) {
    this._hass = hass;
    if (this.cameras) {
      this._updateMotionState();
      this.updateCameras();
    }
  }

  /**
   * Start periodic camera refreshes when the card enters the document.
   */
  connectedCallback() {
    super.connectedCallback();
    this.thumbUpdater = setInterval(() => this.updateCameras(), this.thumbInterval);
  }

  /**
   * Stop periodic camera refreshes when the card leaves the document.
   */
  disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this.thumbUpdater);
  }

  /**
   * Apply YAML card options and initialize each configured camera.
   * @param {Object} config User-supplied Lovelace card configuration.
   * @throws {Error} When the required cameras option is missing.
   */
  setConfig(config) {
    if (!config.cameras) {
      throw new Error("You need to define cameras");
    }

    this.focusOnMotion = config.focus_motion !== false;
    this.thumbInterval = (config.thumb_interval || 10.0) * 1000;
    this.updateInterval = config.update_interval || 1.0;
    this.recordingDuration = config.recording_duration || 10.0;
    this.showCaptureButtons = config.show_capture_buttons !== false;
    this.showLightSwitch = config.show_light_switch === true ||
      (config.show_light_switch === undefined && config.cameras.some((camera) => camera.show_light_switch === true));
    this.liveStream = config.camera_view === "live";
    this.thumbPosition = config.thumb_position || "left";
    this.muted = config.muted === true;
    this.focusInterval = (config.focus_interval || 0) * 1000;
    this._isLongClick = false;
    this._pointerDownTime = 0;

    // The native Home Assistant apps do not support downloading the capture images.
    this.isMobileApp = navigator.userAgent.indexOf("HomeAssistant") > -1;

    const now = Date.now();
    // Cache state and timestamps so later refreshes can detect motion transitions.
    this.cameras = config.cameras.map((camera) => {
      const { states = {} } = this.hass || {};
      const entity = states[camera.entity];
      const attributes = entity?.attributes;
      const motionEntities = Array.isArray(camera.motion_entity) ? camera.motion_entity : [camera.motion_entity].filter(entityId => !!entityId);

      return {
        access_token: attributes?.access_token,
        entity: camera.entity,
        lightEntity: camera.light_entity,
        motion_entities: motionEntities,
        name: attributes?.friendly_name,
        has_motion: motionEntities.some(entityId => states[entityId]?.state === "on"),
        last_motion: now,
        last_update: now,
        refresh_needed: false,
        stream_url: "",
        url: attributes?.entity_picture,
      };
    });
    this.updateCameras = this.throttle(() => this._updateCameras(), this.thumbInterval);
    this._updateSelectedCamera();
  }

  /**
   * Apply motion-state changes immediately and focus the first newly active camera.
   */
  _updateMotionState() {
    const now = Date.now();
    const { states = {} } = this.hass || {};
    const activatedCameras = [];
    let motionChanged = false;

    for (const camera of this.cameras) {
      const hadMotion = camera.has_motion === true;
      camera.has_motion = camera.motion_entities.some((entityId) => states[entityId]?.state === "on");

      if (camera.has_motion !== hadMotion) {
        motionChanged = true;
        if (camera.has_motion) {
          activatedCameras.push(camera);
          camera.refresh_needed = true;
        }
      }

      if (camera.has_motion) {
        camera.last_motion = now;
      }
    }

    if (this.focusOnMotion && activatedCameras.length > 0) {
      this._updateSelectedCamera(activatedCameras.find((camera) => camera === this.selectedCamera) || activatedCameras[0]);
    }

    if (motionChanged) {
      this.cameras = [...this.cameras];
    }
  }

  /**
   * Refresh image URLs and camera ordering at the configured thumbnail interval.
   */
  _updateCameras() {
    this._updateMotionState();

    const now = Date.now();
    const { states = {} } = this.hass || {};

    for (const camera of this.cameras) {
      // Motion marks the thumbnail for refresh; otherwise honor the configured interval.
      if (camera.refresh_needed || now - camera.last_update > this.thumbInterval) {
        camera.last_update = now;
        camera.refresh_needed = false;
      }

      const attributes = states[camera.entity]?.attributes || {};
      camera.access_token = attributes.access_token;
      camera.name = attributes.friendly_name;
      camera.url = `${attributes.entity_picture}&last_update=${camera.last_update}`;
      camera.stream_url = `/api/camera_proxy_stream/${camera.entity}?token=${camera.access_token}&interval=${this.updateInterval}`;
    }

    this.cameras.sort(this._cameraSortComparer);
    this.cameras = [...this.cameras];
  }

  /**
   * Select a camera and schedule the next automatic switch when enabled.
   * @param {Object} [camera] Camera to select; omitted to choose an available camera.
   * @param {boolean} autochanged True when selection was triggered by the rotation timer.
   */
  _updateSelectedCamera(camera, autochanged = false) {
    if (!autochanged) {
      clearTimeout(this.autochangeTimer);
    }

    // Prefer an active camera when the requested camera is unavailable.
    if (!camera || !camera.access_token) {
      let availableCameras = this.cameras.filter((c) => c.access_token && c.has_motion);
      availableCameras.sort(this._cameraSortComparer);
      camera = availableCameras[0] || this.cameras[0];
    }

    if (this.selectedCamera !== camera) {
      this.selectedCamera = camera;
    }

    if (this.focusInterval >= 10000) {
      this.autochangeTimer = setTimeout(() => { this._nextCamera() }, this.focusInterval);
    }
  }

  /**
   * Toggle a configured Home Assistant light without selecting its camera thumbnail.
   * On a long click (pointer pressed > 500ms), opens the light's more-info view instead.
   * @param {MouseEvent} clickEvent Click event from the light control.
   * @param {string} lightEntity Entity ID of the light to toggle.
   * @param {boolean} isLongClick True when the press was a long click.
   * @returns {Promise<void>} Resolves when Home Assistant completes the action.
   */
  async _toggleLight(clickEvent, lightEntity, isLongClick = false) {
    clickEvent.stopPropagation();
    this._isLongClick = false;
    if (isLongClick) {
      this.dispatchEvent(new CustomEvent("hass-more-info", {
        detail: { entityId: lightEntity },
        bubbles: true,
        composed: true,
      }));
    } else {
      await this.hass.callService("light", "toggle", { entity_id: lightEntity });
    }
  }

  /**
   * Advance selection to the next camera, wrapping at the end of the list.
   */
  _nextCamera() {
    let current_index = this.cameras.indexOf(this.selectedCamera);
    let next_index = current_index + 1;
    
    if (next_index >= this.cameras.length) {
      next_index = 0;
    }

    this._updateSelectedCamera(this.cameras[next_index], true);
  }

  /**
   * Compare cameras by their motion state and thumbnail refresh timestamps.
   * @param {Object} cameraA First camera to compare.
   * @param {Object} cameraB Second camera to compare.
   * @returns {number|undefined} Comparison value used by the camera sort.
   */
  _cameraSortComparer(cameraA, cameraB) {
    if (cameraA.has_motion < cameraB.has_motion) {
      return 1;
    }

    if (cameraA.has_motion === cameraB.has_motion) {
      // prefer last_update
      if (cameraA.last_update < cameraB.last_update) {
        return 0;
      }

      return cameraA.last_update === cameraB.last_update ? 0 : -1;
    }
  }

  /**
   * Download a sequence of snapshots at the thumbnail refresh interval.
   * @param {MouseEvent} clickEvent Click event from the camera's record control.
   */
  _recordSequence(clickEvent){
    let currentThumbSnapshotBtn = clickEvent.currentTarget.previousElementSibling;
    let cameraThumbContainer = clickEvent.currentTarget.closest(".thumb");

    let totalSnapshots = this.recordingDuration/(this.thumbInterval/1000);
    let snapshotCount = 1;

    currentThumbSnapshotBtn.click();
    cameraThumbContainer.classList.add("recording");

    let snapshotInterval = setInterval(function(){
      currentThumbSnapshotBtn.click();
      snapshotCount++;

      if (snapshotCount>totalSnapshots) {
        cameraThumbContainer.classList.remove("recording");
        clearInterval(snapshotInterval);
      }

    }, this.thumbInterval);
  }

  /**
   * Define the card layout, thumbnail states, and capture-control styling.
   * @returns {CSSResult} LitElement styles applied to the card shadow root.
   */
  static get styles() {
    return css`
      * {
        box-sizing: border-box;
      }

      :host([preview][layout="panel"]) {
        display: block;
        height: 100%;
        position: relative;
        overflow: hidden;
      }

      :host([preview][layout="panel"]) .container {
        top: 0;
        height: 100%;
      }

      .container {
        height: calc(100% - 80px);
        width: calc(100% - 10px);
        display: flex;
        align-items: stretch;
        position: absolute;
        overflow: hidden;
      }

      .thumbs {
        flex: 1;
        overflow-y: auto;
        position: relative;
        text-align:center;
      }

      .container.thumbs-left,
      .container.thumbs-right,
      .container.thumbs-top,
      .container.thumbs-bottom {
        scrollbar-width: none;
      }

      .container.thumbs-left::-webkit-scrollbar,
      .container.thumbs-right::-webkit-scrollbar,
      .container.thumbs-top::-webkit-scrollbar,
      .container.thumbs-bottom::-webkit-scrollbar {
        display: none;
      }

      .container.thumbs-left,
      .container.thumbs-right {
        overflow-y: auto;
      }

      .container:focus-visible {
        outline: 2px solid var(--primary-color);
        outline-offset: -2px;
      }

      .thumbs-left .thumbs,
      .thumbs-right .thumbs {
        flex: 0 0 calc(16.6667% - 6px);
        min-width: 0;
        overflow: visible;
        z-index: 1;
      }

      .thumbs-left .mainImage,
      .thumbs-right .mainImage {
        position: sticky;
        top: 0;
        height: calc(100% - 2px);
      }

      .thumbs-left .camera-thumbnail,
      .thumbs-right .camera-thumbnail {
        width: 100%;
      }

      .container.thumbs-right {
        flex-direction: row-reverse;
      }

      .container.thumbs-top {
        flex-direction: column;
        overflow-x: auto;
      }

      .container.thumbs-bottom {
        flex-direction: column-reverse;
        overflow-x: auto;
      }

      .container.thumbs-top .thumbs,
      .container.thumbs-bottom .thumbs {
        display: flex;
        flex: 0 0 auto;
        width: 100%;
        overflow: visible;
        z-index: 1;
      }

      .thumbs-top .camera-thumbnail,
      .thumbs-bottom .camera-thumbnail {
        flex: 0 0 calc(16.6667% - 6px);
        min-width: 0;
        margin: 0;
      }

      .thumbs-top .mainImage,
      .thumbs-bottom .mainImage {
        position: sticky;
        left: 0;
        width: 100%;
      }

      .container.thumbs-none .thumbs {
        display: none;
      }

      .camera-thumbnail {
        width: calc(66.6667% - 6px);
        margin: 0 auto;
      }

      @media (hover: hover) {
        .camera-thumbnail:hover,
        .camera-thumbnail:focus-within {
          width: calc(100% - 9px);
        }

        .camera-thumbnail:hover .thumb > img,
        .camera-thumbnail:focus-within .thumb > img {
          min-height: 91px;
        }

        .thumbs-left .camera-thumbnail:hover,
        .thumbs-left .camera-thumbnail:focus-within,
        .thumbs-right .camera-thumbnail:hover,
        .thumbs-right .camera-thumbnail:focus-within {
          width: 150%;
        }

        .thumbs-right .camera-thumbnail:hover,
        .thumbs-right .camera-thumbnail:focus-within {
          margin-left: -50%;
        }

        .thumbs-top .camera-thumbnail:hover,
        .thumbs-top .camera-thumbnail:focus-within,
        .thumbs-bottom .camera-thumbnail:hover,
        .thumbs-bottom .camera-thumbnail:focus-within {
          position: relative;
          z-index: 1;
          flex-basis: calc(25% - 9px);
        }

        .thumbs-top .camera-thumbnail:hover .thumbnail-content,
        .thumbs-top .camera-thumbnail:focus-within .thumbnail-content,
        .thumbs-bottom .camera-thumbnail:hover .thumbnail-content,
        .thumbs-bottom .camera-thumbnail:focus-within .thumbnail-content {
          width: 66.6667%;
          transform: scale(1.5);
          transform-origin: left top;
        }

        .thumbs-bottom .camera-thumbnail:hover .thumbnail-content,
        .thumbs-bottom .camera-thumbnail:focus-within .thumbnail-content {
          transform-origin: left bottom;
        }

        .thumbs-top .camera-thumbnail:hover .thumb > img,
        .thumbs-top .camera-thumbnail:focus-within .thumb > img,
        .thumbs-bottom .camera-thumbnail:hover .thumb > img,
        .thumbs-bottom .camera-thumbnail:focus-within .thumb > img {
          min-height: 60.6667px;
        }

        /* Counter the thumbnail scale so the bar remains 48px tall. */
        .thumbs-top .camera-thumbnail:hover .toolbar,
        .thumbs-top .camera-thumbnail:focus-within .toolbar,
        .thumbs-bottom .camera-thumbnail:hover .toolbar,
        .thumbs-bottom .camera-thumbnail:focus-within .toolbar {
          width: calc(150% - 12px - var(--thumb-border-width) - var(--thumb-border-width) - var(--thumb-border-width));
          right: auto;
          transform: scale(0.666667);
          transform-origin: left bottom;
        }
      }

      @media (hover: hover) and (pointer: fine) {
        .camera-thumbnail:not(:hover):not(:focus-within) .toolbar {
          opacity: 0;
          pointer-events: none;
        }
      }

      @media (any-pointer: coarse) {
        .camera-thumbnail:not(:hover):not(:focus-within) .toolbar {
          opacity: 1;
          pointer-events: auto;
        }
      }

      .thumb > img {
        width: 100%;
        height: auto;
        min-height: 60.6667px;
        border: 1px solid var(--primary-background-color);
      }

      .thumb {
        --thumb-border-width: 1px;
        width: 100%;
        padding: 2px 4px;
        position: relative;
      }

      .thumb.motion, .thumb.selected {
        --thumb-border-width: 1px;
      }

      .thumb.recording:not(.motion):not(.selected) {
        --thumb-border-width: 3px;
      }

      .thumb.motion > img {
        border: 1px solid var(--primary-color);
      }

      .thumb.selected img {
        border: 1px solid var(--accent-color);
      }

      img {
        display: block;
      }

      .mainImage {
        margin-top: 2px;
        flex: 3;
        height: 100%;
        position: relative;
        align-items: flex-start;
        justify-content: flex-start;
        overflow: hidden;
      }

      .mainImage > img {
        display: inline-block;
        max-width: 100%;
        max-height: 100%;
      }

      .loading {
        text-align: center;
        font-size: 1.2rem;
        margin-top: 3rem;
      }

      .toolbar {
        position: absolute;
        left: calc(4px + var(--thumb-border-width));
        right: calc(4px + var(--thumb-border-width));
        bottom: calc(2px + var(--thumb-border-width));
        height: 48px;
        display: grid;
        grid-template-columns: minmax(0, 1fr) min(36px, 25%) min(36px, 25%) minmax(0, 1fr);
        align-items: center;
        color: var(--ha-picture-card-text-color, white);
        background: var(--ha-picture-card-background-color, rgba(0, 0, 0, 0.3));
      }

      .toolbar a, .toolbar button {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        max-width: 36px;
        height: 36px;
        padding: 0;
        color: inherit;
        --mdc-icon-size: 22px;
        background: transparent;
        border: 0;
        cursor: pointer;
      }

      .toolbar ha-icon {
        max-width: 100%;
      }

      .toolbar a:focus-visible, .toolbar button:focus-visible {
        outline: 2px solid currentColor;
        outline-offset: -2px;
      }

      .snapshot {
        grid-column: 2;
      }

      .record {
        grid-column: 3;
      }

      .light-switch {
        grid-column: 4;
        justify-self: end;
      }

      .light-switch.on {
        color: var(--state-light-active-color, var(--warning-color));
      }

      .recording img{
        border: 3px solid red;
      }

    `;
  }

  /**
   * Limit callback frequency while retaining the latest call made during the delay.
   * @param {Function} callback Function to invoke.
   * @param {number} delay Minimum delay between invocations, in milliseconds.
   * @returns {Function} Throttled wrapper around the callback.
   */
  throttle(callback, delay) {
    let isThrottled = false,
      args,
      context;

    /**
     * Invoke immediately, then replay at most one call with the latest arguments.
     * @returns {void}
     */
    function wrapper() {
      if (isThrottled) {
        args = arguments;
        context = this;
        return;
      }

      isThrottled = true;
      callback.apply(this, arguments);

      setTimeout(() => {
        isThrottled = false;
        if (args) {
          wrapper.apply(context, args);
          args = context = null;
        }
      }, delay);
    }

    return wrapper;
  }
}
customElements.define("surveillance-card", SurveillanceCard);