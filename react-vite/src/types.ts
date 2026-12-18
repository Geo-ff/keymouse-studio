export type MouseButton = 'left' | 'right' | 'middle';
export type ClickMode = 'single' | 'double';
export type LoopMode = 'count' | 'infinite';
export type EditorLoopMode = LoopMode | 'duration';
export type PositionMode = 'current' | 'fixed';
export type EngineState = 'idle' | 'countdown' | 'recording' | 'running' | 'paused' | 'stopping' | 'error';
export type OperationType = 'clicker' | 'timed_click' | 'recording' | 'playback';
export type ServiceMode = 'mock' | 'real';
export type RunState = ServiceState['runState'];
export type BackendErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED_LOCAL_CLIENT'
  | 'ORIGIN_NOT_ALLOWED'
  | 'NOT_FOUND'
  | 'METHOD_NOT_ALLOWED'
  | 'OPERATION_CONFLICT'
  | 'INVALID_STATE_TRANSITION'
  | 'SCRIPT_NOT_FOUND'
  | 'SCRIPT_VERSION_UNSUPPORTED'
  | 'SETTINGS_INVALID'
  | 'HOTKEY_REGISTRATION_FAILED'
  | 'INPUT_PERMISSION_DENIED'
  | 'DISPLAY_LAYOUT_CHANGED'
  | 'ENGINE_INTERNAL_ERROR';
export type ErrorCode = BackendErrorCode | 'CONNECTION_ERROR' | 'CAPABILITY_UNAVAILABLE';

export interface ErrorDetail {
  code: ErrorCode;
  message: string;
  details: Record<string, unknown>;
  retryable: boolean;
  operationId: string | null;
}

export interface ErrorResponse {
  error: ErrorDetail;
}

export interface ActionBase {
  id: string;
  enabled: boolean;
  delayBeforeMs: number;
}

export interface MouseMoveAction extends ActionBase {
  type: 'mouse_move';
  payload: { x: number; y: number; durationMs: number };
}

/** Raw mouse motion (what 3D games read for camera control), spread over durationMs. */
export interface MouseMoveRelativeAction extends ActionBase {
  type: 'mouse_move_relative';
  payload: { dx: number; dy: number; durationMs: number };
}

export interface MouseButtonDownAction extends ActionBase {
  type: 'mouse_button_down';
  payload: { button: MouseButton };
}

export interface MouseButtonUpAction extends ActionBase {
  type: 'mouse_button_up';
  payload: { button: MouseButton };
}

export interface MouseClickAction extends ActionBase {
  type: 'mouse_click';
  payload: { button: MouseButton; clickCount: 1 | 2; x: number | null; y: number | null; intervalMs: number };
}

export interface MouseWheelAction extends ActionBase {
  type: 'mouse_wheel';
  payload: { deltaX: number; deltaY: number };
}

export interface KeyDownAction extends ActionBase {
  type: 'key_down';
  payload: { keyCode: string; scanCode: number | null; extended: boolean };
}

export interface KeyUpAction extends ActionBase {
  type: 'key_up';
  payload: { keyCode: string; scanCode: number | null; extended: boolean };
}

/** Remember the current cursor position (playback start is remembered automatically). */
export interface MousePositionSaveAction extends ActionBase {
  type: 'mouse_position_save';
  payload: Record<string, never>;
}

/** Move the cursor back to the remembered position. */
export interface MousePositionRestoreAction extends ActionBase {
  type: 'mouse_position_restore';
  payload: Record<string, never>;
}

export interface WaitAction extends ActionBase {
  type: 'wait';
  payload: { durationMs: number };
}

export type ScriptAction =
  | MouseMoveAction
  | MouseMoveRelativeAction
  | MouseButtonDownAction
  | MouseButtonUpAction
  | MouseClickAction
  | MouseWheelAction
  | KeyDownAction
  | KeyUpAction
  | MousePositionSaveAction
  | MousePositionRestoreAction
  | WaitAction;
export type ActionType = ScriptAction['type'];

export interface ScriptSettings {
  speedMultiplier: number;
  loopMode: LoopMode;
  loopCount: number;
  countdownMs: number;
}

export interface Script {
  schemaVersion: 1;
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  settings: ScriptSettings;
  actions: ScriptAction[];
}

export interface ScriptCreate {
  name: string;
  description: string;
  settings: ScriptSettings;
  actions: ScriptAction[];
}

export type ScriptUpdate = Script;
export interface ScriptValidationRequest { script: Record<string, unknown>; }
export interface ScriptValidationResponse { valid: true; script: Script; }

export interface StateSnapshot {
  operationId: string | null;
  operationType: OperationType | null;
  state: EngineState;
  sequence: number;
  startedAt: string | null;
  elapsedMs: number;
  progress: number | null;
  currentActionIndex: number | null;
  completedCount: number;
  countdownRemainingMs: number;
  error: ErrorDetail | null;
}

export interface OperationTransition {
  operationId: string;
  state: EngineState;
  snapshot: StateSnapshot;
}

export interface RecordingStopResponse extends OperationTransition { recordingResultId: string; }
export interface RecordingResult {
  id: string;
  operationId: string;
  durationMs: number;
  actionCount: number;
  actions: ScriptAction[];
}

export type ClickerInputType = 'mouse' | 'keyboard';

export interface KeySpec {
  keyCode: string;
  scanCode: number | null;
  extended: boolean;
}

export interface ClickerConfig {
  inputType?: ClickerInputType;
  button: MouseButton;
  clickCount: 1 | 2;
  intervalMs: number;
  repeatMode: LoopMode;
  repeatCount: number;
  positionMode: PositionMode;
  x: number | null;
  y: number | null;
  countdownMs: number;
  keys?: KeySpec[];
  pressDurationMs?: number;
}

export interface TimedClickConfig extends ClickerConfig { delayMs: number; }
/** absolute: desktop cursor positions; relative: raw mouse motion for 3D game cameras. */
export type MouseMoveMode = 'absolute' | 'relative';

export interface RecordingConfig {
  recordMouseMove: boolean;
  mouseMoveMode?: MouseMoveMode;
  minMoveSampleMs: number;
  moveErrorPx: number;
  recordWheel: boolean;
  recordMouse: boolean;
  recordKeyboard: boolean;
  controlHotkeys?: string[];
}

export interface PlaybackRequest {
  scriptId: string | null;
  inlineScript: Script | null;
  speedMultiplier: number;
  loopMode: LoopMode;
  loopCount: number;
  loopDurationMs: number | null;
  countdownMs: number;
  startDelayMs?: number | null;
}

export interface PlaybackOptions {
  times: number;
  speedMultiplier: number;
  loop: boolean;
  loopMode: EditorLoopMode;
  loopDurationMs?: number;
  countdownMs?: number;
  /** Scheduled start: wait this long (after any countdown) before the first action. */
  startDelayMs?: number;
}

export interface EmergencyStopResponse {
  operationId: string | null;
  state: 'idle';
  releasedInputCount: number;
  releaseFailures: string[];
}

export interface CapabilityStatus {
  status: 'available' | 'unavailable';
  reason: string | null;
}

export interface Capabilities {
  platform: string;
  platformVersion: string;
  input: CapabilityStatus;
  globalHotkey: CapabilityStatus;
  display: CapabilityStatus;
  displayCount: number | null;
  dpiAwareness: CapabilityStatus;
}

export interface HealthResponse {
  status: 'ok';
  appVersion: string;
  protocolVersion: number;
  engineState: EngineState;
}

export type EventType =
  | 'engine.state_snapshot'
  | 'operation.state_changed'
  | 'operation.progress'
  | 'recording.action_captured'
  | 'recording.snapshot'
  | 'error.raised';

export interface EventEnvelope<T = unknown> {
  protocolVersion: number;
  eventId: string;
  sequence: number;
  timestamp: string;
  operationId: string | null;
  type: EventType;
  payload: T;
}

export interface StateSnapshotEvent extends EventEnvelope<StateSnapshot> {
  type: 'engine.state_snapshot' | 'operation.state_changed' | 'operation.progress';
}

export interface RecordingActionCapturedPayload { action: ScriptAction; actionCount: number; }

/**
 * What a system notification is about. Each kind can be switched off on its own in 设置 → 系统通知,
 * e.g. silence the auto-clicker while keeping recording and playback notifications.
 */
export type NotificationCategory = 'clicker' | 'timed' | 'recording' | 'playback' | 'emergency' | 'warnings';

export interface NotificationPrefs {
  /** Master switch: when off, no system notification is shown at all. */
  enabled: boolean;
  categories: Record<NotificationCategory, boolean>;
}

export interface AppSettings {
  emergencyHotkey: string;
  recordStartHotkey: string;
  recordStopHotkey: string;
  playbackStartHotkey: string;
  playbackStopHotkey: string;
  /** Global hotkey that starts/stops the auto clicker with the clicker page's last settings. */
  clickerToggleHotkey: string;
  /** Global hotkey that pauses or resumes whatever is running. */
  pauseToggleHotkey: string;
  /** Global hotkey per script id: press to run that script, press again to stop it. */
  scriptHotkeys: Record<string, string>;
  countdownEnabled: boolean;
  countdownSeconds: number;
  theme: 'light' | 'dark';
  serviceMode: ServiceMode;
  recordMouseMove: boolean;
  minRecordInterval: number;
  defaultSpeedMultiplier: number;
  defaultLoopTimes: number;
  /** Which system notifications to show (kept on this machine only). */
  notifications: NotificationPrefs;
}

export interface BackendSettings {
  defaultSpeedMultiplier: number;
  defaultLoopMode: LoopMode;
  defaultLoopCount: number;
  defaultCountdownMs: number;
  emergencyStopHotkey: string;
  recordStartHotkey: string;
  recordStopHotkey: string;
  playbackStartHotkey: string;
  playbackStopHotkey: string;
  clickerToggleHotkey?: string;
  pauseToggleHotkey?: string;
  scriptHotkeys?: Record<string, string>;
}

export interface HotkeyValidationResponse {
  valid: true;
  normalizedHotkey: string;
  availability: 'available' | 'unavailable';
  reason: string | null;
}

export interface SettingsResponse { settings: AppSettings; }
export interface SettingsUpdateRequest { settings: Partial<AppSettings>; }
export interface HotkeyStatus {
  key: string;
  available: boolean;
  registered: boolean;
  reason?: string | null;
}
export interface HotkeyUpdateRequest { key: string; }
export interface HotkeyUpdateResponse { hotkey: HotkeyStatus; }

export interface MousePosition { x: number; y: number; }
export interface ServiceState {
  snapshot: StateSnapshot;
  runState: 'idle' | 'running' | 'paused' | 'emergency';
  recordingState: 'idle' | 'recording' | 'paused' | 'stopped';
  clickerCount: number;
  clickerRunningTime: number;
  nextClickCountdown: number;
  recordingTime: number;
  recordingActionCount: number;
  recordingActions: ScriptAction[];
  playbackProgress: number;
  playbackCurrentIndex: number;
  playbackCurrentLoop: number;
  playbackLoopRemainingMs: number;
  mousePos: MousePosition;
  keyboardListening: boolean;
  countdownRemaining: number;
  timedClickCount: number;
  timedClickRunningTime: number;
  timedClickCountdown: number;
  /** Script of the most recent playback request (id is null for an unsaved script). */
  playbackScript: { id: string | null; name: string } | null;
}

export type StateChangeListener = (state: ServiceState) => void;
export type ErrorListener = (error: ErrorDetail | null) => void;

export interface IAutomationService {
  readonly mode: ServiceMode;
  onStateChange(listener: StateChangeListener): () => void;
  onError(listener: ErrorListener): () => void;
  initialize(): Promise<void>;
  getState(): Promise<ServiceState>;
  getMousePosition(): Promise<MousePosition>;
  startClicker(config: ClickerConfig): Promise<OperationTransition>;
  pauseClicker(): Promise<OperationTransition>;
  resumeClicker(): Promise<OperationTransition>;
  stopClicker(): Promise<OperationTransition>;
  startTimedClick(config: TimedClickConfig): Promise<OperationTransition>;
  stopTimedClick(): Promise<OperationTransition>;
  startRecording(config?: RecordingConfig): Promise<OperationTransition>;
  pauseRecording(): Promise<OperationTransition>;
  resumeRecording(): Promise<OperationTransition>;
  stopRecording(): Promise<RecordingStopResponse>;
  discardRecording(): Promise<void>;
  getRecordingResult(recordingResultId: string): Promise<RecordingResult>;
  playback(script: Script, options: PlaybackOptions): Promise<OperationTransition>;
  pausePlayback(): Promise<OperationTransition>;
  resumePlayback(): Promise<OperationTransition>;
  stopPlayback(): Promise<OperationTransition>;
  emergencyStop(): Promise<EmergencyStopResponse>;
  validateScript(script: Script): Promise<ScriptValidationResponse>;
  saveScript(script: Script): Promise<Script>;
  loadScript(id: string): Promise<Script>;
  listScripts(): Promise<Script[]>;
  duplicateScript(id: string): Promise<Script>;
  deleteScript(id: string): Promise<void>;
  getSettings(): Promise<AppSettings>;
  updateSettings(settings: Partial<AppSettings>): Promise<AppSettings>;
  getCapabilities(): Promise<Capabilities>;
  getHotkeyStatus(): Promise<HotkeyStatus>;
  dispose(): Promise<void>;
}

export interface DesktopConnectionInfo { host: string; port: number; token: string; }
export interface DesktopNotificationOptions {
  title: string;
  message: string;
  detail?: string;
}

export type DesktopUpdateStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'installing'
  | 'dev-mode'
  | 'error'
  | 'busy';

export interface DesktopUpdateState {
  status: DesktopUpdateStatus | string;
  currentVersion?: string;
  version?: string | null;
  percent?: number;
  transferred?: number;
  total?: number;
  message?: string;
  releaseDate?: string | null;
  releaseNotes?: string | null;
  label?: string;
  checking?: boolean;
  downloading?: boolean;
}

export interface DesktopAboutInfo {
  appTitle: string;
  description: string;
  version: string;
  githubUrl: string;
  githubOwner: string;
  githubRepo: string;
  isPackaged: boolean;
  releaseDate?: string | null;
  update?: DesktopUpdateState;
}

export interface DesktopApi {
  getConnectionInfo(): Promise<DesktopConnectionInfo>;
  setTheme?(theme: 'light' | 'dark' | 'system'): Promise<{ ok: boolean; dark: boolean }>;
  showNotification?(options: DesktopNotificationOptions): Promise<{ ok: boolean; reason?: string }>;
  /** Open the operating system's notification settings (Windows: 设置 → 系统 → 通知). */
  openNotificationSettings?(): Promise<{ ok: boolean; reason?: string }>;
  getAppVersion?(): Promise<string>;
  getAboutInfo?(): Promise<DesktopAboutInfo>;
  openExternal?(url: string): Promise<{ ok: boolean }>;
  checkForUpdates?(): Promise<DesktopUpdateState & { status: string; silent?: boolean }>;
  getUpdateState?(): Promise<DesktopUpdateState>;
  downloadUpdate?(): Promise<{ status: string; version?: string; message?: string }>;
  installUpdate?(): Promise<{ status: string }>;
  onUpdateState?(handler: (state: DesktopUpdateState) => void): () => void;
  onOpenAbout?(handler: () => void): () => void;
  onOpenUpdatePrompt?(handler: () => void): () => void;
  setGlobalHotkeys?(bindings: Record<string, string>): Promise<{
    ok: boolean;
    failed: Array<{ actionId: string; hotkey: string; accelerator: string }>;
  }>;
  onGlobalHotkey?(handler: (payload: { actionId: string }) => void): () => void;
  /** Ask where to save and write a text file (desktop only). */
  saveTextFile?(options: { defaultName: string; content: string }): Promise<{ ok: boolean; canceled?: boolean; path?: string }>;
  /** Show / hide the always-on-top mini status window. */
  toggleMiniWindow?(force?: boolean): Promise<{ visible: boolean }>;
  /** From the mini window: ask the main window to act (it owns the task state). */
  sendMiniCommand?(command: 'pauseToggle' | 'stopActive' | 'emergency' | 'showMain'): Promise<{ ok: boolean }>;
  /** Text shown in the tray icon tooltip. */
  setShellStatus?(text: string): Promise<{ ok: boolean }>;
  getDesktopPrefs?(): Promise<DesktopPrefs>;
  /** `lastRunVersion` is accepted only as the running app's own version. */
  setDesktopPrefs?(update: Partial<Pick<DesktopPrefs, 'closeBehavior' | 'lastRunVersion'>>): Promise<DesktopPrefs>;
}

export type CloseBehavior = 'ask' | 'tray' | 'quit';
export interface DesktopPrefs {
  closeBehavior: CloseBehavior;
  miniVisible: boolean;
  /** Version whose 「已更新到」 notes were last shown (or that was freshly installed). */
  lastRunVersion?: string | null;
}

declare global {
  interface Window { desktop?: DesktopApi; }
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  enabled: true,
  categories: {
    clicker: true,
    timed: true,
    recording: true,
    playback: true,
    emergency: true,
    warnings: true,
  },
};

export const DEFAULT_SETTINGS: AppSettings = {
  emergencyHotkey: 'F12',
  recordStartHotkey: '',
  recordStopHotkey: '',
  playbackStartHotkey: '',
  playbackStopHotkey: '',
  clickerToggleHotkey: '',
  pauseToggleHotkey: '',
  scriptHotkeys: {},
  countdownEnabled: true,
  countdownSeconds: 3,
  theme: 'light',
  serviceMode: 'real',
  recordMouseMove: true,
  minRecordInterval: 50,
  defaultSpeedMultiplier: 1,
  defaultLoopTimes: 1,
  notifications: DEFAULT_NOTIFICATION_PREFS,
};

export const INITIAL_SNAPSHOT: StateSnapshot = {
  operationId: null,
  operationType: null,
  state: 'idle',
  sequence: 0,
  startedAt: null,
  elapsedMs: 0,
  progress: null,
  currentActionIndex: null,
  completedCount: 0,
  countdownRemainingMs: 0,
  error: null,
};
