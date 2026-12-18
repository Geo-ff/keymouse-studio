/* =========================================================================
   Settings — 设置页面
   急停热键、运行参数、外观偏好、Mock/Real 模式
   ========================================================================= */

import { useEffect, useState } from 'react';
import { Zap, Clock, Palette, Cpu, MousePointerClick, Play, Keyboard, Bell } from 'lucide-react';
import { useService } from '../hooks/useService';
import { Toggle, Input, Select, Button } from '../components/ui';
import type { AppSettings, CloseBehavior, NotificationCategory } from '../types';
import {
  collectReservedHotkeys,
  eventToHotkey,
  findHotkeyConflict,
  formatHotkeyLabel,
  globalHotkeyWarning,
  hotkeyFieldLabel,
  normalizeHotkeyDisplay,
} from '../utils/hotkey';
import { isMockModeAllowed } from '../utils/runtime';
import { useToast } from '../providers/ToastProvider';
import {
  NOTIFICATION_CATEGORIES,
  countEnabledCategories,
  normalizeNotificationPrefs,
  withNotificationCategory,
} from '../utils/notificationPrefs';
import { sendTestSystemAlert } from '../utils/systemAlert';

interface SettingsProps {
  settings: AppSettings;
  onUpdate: (settings: Partial<AppSettings>) => void;
}

type HotkeyField = 'emergencyHotkey' | 'recordStartHotkey' | 'recordStopHotkey' | 'playbackStartHotkey' | 'playbackStopHotkey' | 'clickerToggleHotkey' | 'pauseToggleHotkey';

const HOTKEY_SUGGESTIONS = [
  { label: '开始录制', value: 'F9' },
  { label: '停止录制', value: 'F10' },
  { label: '开始回放', value: 'F5' },
  { label: '停止回放', value: 'F6' },
  { label: '连点器开关', value: 'F8' },
];

export function Settings({ settings, onUpdate, ...qoderProps }: SettingsProps & Record<string, any>) {
  const { mode, capabilities, hotkey, scripts } = useService();
  const toast = useToast();
  const canSetCloseBehavior = typeof window !== 'undefined' && Boolean(window.desktop?.setDesktopPrefs);
  const [closeBehavior, setCloseBehavior] = useState<CloseBehavior>('ask');
  useEffect(() => {
    void window.desktop?.getDesktopPrefs?.().then(prefs => setCloseBehavior(prefs.closeBehavior)).catch(() => undefined);
  }, []);
  const notifications = normalizeNotificationPrefs(settings.notifications);
  const enabledCategoryCount = countEnabledCategories(notifications);
  const canOpenSystemNotificationSettings = typeof window !== 'undefined' && Boolean(window.desktop?.openNotificationSettings);
  const setNotificationCategory = (category: NotificationCategory, enabled: boolean) => {
    onUpdate({ notifications: withNotificationCategory(notifications, category, enabled) });
  };
  const testNotification = () => {
    void sendTestSystemAlert().then(sent => {
      if (sent) toast.info('已发送测试通知。没看到的话，请检查 Windows 通知设置和「专注助手 / 请勿打扰」');
      else toast.error('系统通知不可用，请在 Windows 通知设置中允许 KeyMouse Studio 发送通知');
    });
  };
  const openSystemNotificationSettings = () => {
    void window.desktop?.openNotificationSettings?.()
      .then(result => { if (!result.ok) toast.error('当前系统无法直接打开通知设置'); })
      .catch(() => toast.error('无法打开系统通知设置'));
  };
  const changeCloseBehavior = (value: CloseBehavior) => {
    setCloseBehavior(value);
    void window.desktop?.setDesktopPrefs?.({ closeBehavior: value })
      .then(prefs => setCloseBehavior(prefs.closeBehavior))
      .catch(() => toast.error('保存失败，请重试'));
  };
  const [hotkeyDrafts, setHotkeyDrafts] = useState<Record<HotkeyField, string>>({
    emergencyHotkey: settings.emergencyHotkey,
    recordStartHotkey: settings.recordStartHotkey,
    recordStopHotkey: settings.recordStopHotkey,
    playbackStartHotkey: settings.playbackStartHotkey,
    playbackStopHotkey: settings.playbackStopHotkey,
    clickerToggleHotkey: settings.clickerToggleHotkey,
    pauseToggleHotkey: settings.pauseToggleHotkey,
  });

  useEffect(() => {
    setHotkeyDrafts({
      emergencyHotkey: settings.emergencyHotkey,
      recordStartHotkey: settings.recordStartHotkey,
      recordStopHotkey: settings.recordStopHotkey,
      playbackStartHotkey: settings.playbackStartHotkey,
      playbackStopHotkey: settings.playbackStopHotkey,
      clickerToggleHotkey: settings.clickerToggleHotkey,
      pauseToggleHotkey: settings.pauseToggleHotkey,
    });
  }, [
    settings.emergencyHotkey,
    settings.recordStartHotkey,
    settings.recordStopHotkey,
    settings.playbackStartHotkey,
    settings.playbackStopHotkey,
    settings.clickerToggleHotkey,
    settings.pauseToggleHotkey,
  ]);

  /** All bound hotkeys (including per-script ones) with the editor drafts applied on top. */
  const reservedWithDrafts = (overrides: Record<string, string>) => ({
    ...collectReservedHotkeys(settings),
    ...hotkeyDrafts,
    ...overrides,
  });

  const captureHotkey = (field: HotkeyField, e: React.KeyboardEvent) => {
    e.preventDefault();
    if (e.key === 'Backspace' || e.key === 'Delete') {
      if (field === 'emergencyHotkey') {
        toast.error('急停热键不能为空');
        return;
      }
      setHotkeyDrafts(prev => ({ ...prev, [field]: '' }));
      onUpdate({ [field]: '' });
      return;
    }
    const captured = eventToHotkey(e);
    if (!captured) return;
    const normalized = normalizeHotkeyDisplay(captured);
    const conflictWith = findHotkeyConflict(field, normalized, reservedWithDrafts({ [field]: normalized }));
    if (conflictWith) {
      toast.error(`与「${hotkeyFieldLabel(conflictWith, scripts)}」冲突, 请更换按键`);
      return;
    }
    setHotkeyDrafts(prev => ({ ...prev, [field]: normalized }));
    onUpdate({ [field]: normalized });
    const warning = globalHotkeyWarning(normalized);
    if (warning) toast.info(warning);
  };

  const clearHotkey = (field: HotkeyField) => {
    if (field === 'emergencyHotkey') {
      toast.error('急停热键不能为空');
      return;
    }
    setHotkeyDrafts(prev => ({ ...prev, [field]: '' }));
    onUpdate({ [field]: '' });
  };

  const applySuggestions = () => {
    const next: Partial<Record<HotkeyField, string>> = {
      recordStartHotkey: 'F9',
      recordStopHotkey: 'F10',
      playbackStartHotkey: 'F5',
      playbackStopHotkey: 'F6',
      clickerToggleHotkey: 'F8',
    };
    const merged: Record<string, string> = reservedWithDrafts(next as Record<string, string>);
    for (const field of Object.keys(next) as HotkeyField[]) {
      const value = next[field];
      if (!value) continue;
      const conflictWith = findHotkeyConflict(field, value, merged);
      if (conflictWith) {
        toast.error(`推荐配置与「${hotkeyFieldLabel(conflictWith, scripts)}」冲突`);
        return;
      }
    }
    setHotkeyDrafts(prev => ({ ...prev, ...next }));
    onUpdate(next);
  };

  const renderHotkeyRow = (field: HotkeyField, label: string, allowEmpty = true) => (
    <div className="field-row" style={{ alignItems: 'center' }}>
      <label className="field-label" style={{ width: 140 }}>{label}</label>
      <input
        className="input"
        style={{ width: 160, textAlign: 'center', fontFamily: 'var(--font-sans)', fontVariantNumeric: 'tabular-nums' }}
        value={formatHotkeyLabel(hotkeyDrafts[field], allowEmpty ? '点击后按键' : '')}
        onKeyDown={e => captureHotkey(field, e)}
        onChange={() => {}}
        readOnly
        placeholder={allowEmpty ? '未设置' : '必填'}
      />
      {allowEmpty && (
        <Button size="sm" variant="ghost" onClick={() => clearHotkey(field)} disabled={!hotkeyDrafts[field]}>
          清空
        </Button>
      )}
    </div>
  );

  return (
    <div style={{ ...({ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)', maxWidth: 720 }), ...((qoderProps as any)?.style) }} className={(qoderProps as any)?.className} data-qoder-id={(qoderProps as any)?.["data-qoder-id"]} data-qoder-source={(qoderProps as any)?.["data-qoder-source"]}>
      {/* 安全设置 */}
      <div className="panel" data-qoder-id="qel-panel-01a60bfa" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-panel-01a60bfa&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;panel&quot;,&quot;loc&quot;:{&quot;line&quot;:39,&quot;column&quot;:7}}">
        <div className="panel-header" data-qoder-id="qel-panel-header-1d0dd807" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-panel-header-1d0dd807&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;panel-header&quot;,&quot;loc&quot;:{&quot;line&quot;:40,&quot;column&quot;:9}}">
          <span className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }} data-qoder-id="qel-panel-title-ca06da8e" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-panel-title-ca06da8e&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;panel-title&quot;,&quot;loc&quot;:{&quot;line&quot;:41,&quot;column&quot;:11}}">
            <Zap size={14} style={{ color: 'var(--color-danger)' }}  data-qoder-id="qel-zap-da291ada" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-zap-da291ada&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;zap&quot;,&quot;loc&quot;:{&quot;line&quot;:42,&quot;column&quot;:13}}"/> 安全机制
          </span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }} data-qoder-id="qel-div-ae6a449f" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-div-ae6a449f&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;div&quot;,&quot;loc&quot;:{&quot;line&quot;:45,&quot;column&quot;:9}}">
          {renderHotkeyRow('emergencyHotkey', '急停热键', false)}
          <p className="text-sm text-tertiary" style={{ margin: 0, paddingLeft: 140 }}>
            支持修饰键组合（如 Ctrl+Shift+F12）。在输入框内按下目标按键即可设置。
          </p>

          <div className="field-row" data-qoder-id="qel-field-row-bf088633" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-field-row-bf088633&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;field-row&quot;,&quot;loc&quot;:{&quot;line&quot;:59,&quot;column&quot;:11}}">
            <label className="field-label" style={{ width: 140 }} data-qoder-id="qel-field-label-5be9fbb7" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-field-label-5be9fbb7&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;field-label&quot;,&quot;loc&quot;:{&quot;line&quot;:60,&quot;column&quot;:13}}">运行前倒计时</label>
            <Toggle
              checked={settings.countdownEnabled}
              onChange={v => onUpdate({ countdownEnabled: v })}
              label={settings.countdownEnabled ? '已开启' : '已关闭'}
             data-qoder-id="qel-toggle-97f7e137" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-toggle-97f7e137&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;toggle&quot;,&quot;loc&quot;:{&quot;line&quot;:61,&quot;column&quot;:13}}"/>
          </div>

          {settings.countdownEnabled && (
            <div className="field-row" style={{ paddingLeft: 140 }} data-qoder-id="qel-field-row-c2088aec" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-field-row-c2088aec&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;field-row&quot;,&quot;loc&quot;:{&quot;line&quot;:69,&quot;column&quot;:13}}">
              <label className="field-label" data-qoder-id="qel-field-label-58e9f6fe" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-field-label-58e9f6fe&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;field-label&quot;,&quot;loc&quot;:{&quot;line&quot;:70,&quot;column&quot;:15}}">倒计时秒数</label>
              <Input
                type="number"
                variant="number"
                value={settings.countdownSeconds}
                onChange={e => onUpdate({ countdownSeconds: Math.max(1, +e.target.value) })}
                style={{ width: 80 }}
                min={1}
                max={10}
               data-qoder-id="qel-input-dbf74c84" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-input-dbf74c84&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;input&quot;,&quot;loc&quot;:{&quot;line&quot;:71,&quot;column&quot;:15}}"/>
              <span className="text-sm text-tertiary" data-qoder-id="qel-text-sm-d0c6ad8f" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-text-sm-d0c6ad8f&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;text-sm&quot;,&quot;loc&quot;:{&quot;line&quot;:80,&quot;column&quot;:15}}">秒</span>
            </div>
          )}
          <span className="text-sm text-tertiary" style={{ paddingLeft: 140, lineHeight: 1.6 }}>
            只在点击按钮启动时生效，留出切换到目标窗口的时间；用快捷键启动和定时任务会立即开始。
          </span>
        </div>
      </div>

      {/* 外观 */}
      <div className="panel" data-qoder-id="qel-panel-6462538d" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-panel-6462538d&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;panel&quot;,&quot;loc&quot;:{&quot;line&quot;:87,&quot;column&quot;:7}}">
        <div className="panel-header" data-qoder-id="qel-panel-header-f6cfe07c" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-panel-header-f6cfe07c&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;panel-header&quot;,&quot;loc&quot;:{&quot;line&quot;:88,&quot;column&quot;:9}}">
          <span className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }} data-qoder-id="qel-panel-title-b2ceb6cc" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-panel-title-b2ceb6cc&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;panel-title&quot;,&quot;loc&quot;:{&quot;line&quot;:89,&quot;column&quot;:11}}">
            <Palette size={14}  data-qoder-id="qel-palette-28154c9a" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-palette-28154c9a&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;palette&quot;,&quot;loc&quot;:{&quot;line&quot;:90,&quot;column&quot;:13}}"/> 外观
          </span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }} data-qoder-id="qel-div-a64032b3" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-div-a64032b3&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;div&quot;,&quot;loc&quot;:{&quot;line&quot;:93,&quot;column&quot;:9}}">
          <div className="field-row" data-qoder-id="qel-field-row-511027ce" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-field-row-511027ce&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;field-row&quot;,&quot;loc&quot;:{&quot;line&quot;:94,&quot;column&quot;:11}}">
            <label className="field-label" style={{ width: 140 }} data-qoder-id="qel-field-label-c7ece452" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-field-label-c7ece452&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;field-label&quot;,&quot;loc&quot;:{&quot;line&quot;:95,&quot;column&quot;:13}}">主题</label>
            <Select
              value={settings.theme}
              onChange={e => onUpdate({ theme: e.target.value as 'light' | 'dark' })}
              style={{ width: 120 }}
             data-qoder-id="qel-select-289ed3e6" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-select-289ed3e6&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;select&quot;,&quot;loc&quot;:{&quot;line&quot;:96,&quot;column&quot;:13}}">
              <option value="light" data-qoder-id="qel-option-c5906fc5" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-option-c5906fc5&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;option&quot;,&quot;loc&quot;:{&quot;line&quot;:101,&quot;column&quot;:15}}">浅色</option>
              <option value="dark" data-qoder-id="qel-option-c4906e32" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-option-c4906e32&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;option&quot;,&quot;loc&quot;:{&quot;line&quot;:102,&quot;column&quot;:15}}">深色</option>
            </Select>
          </div>
        </div>
      </div>

      {/* 系统通知 */}
      <div className="panel">
        <div className="panel-header">
          <span className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
            <Bell size={14} /> 系统通知
          </span>
          <Button size="sm" variant="secondary" onClick={testNotification}>发送测试通知</Button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
          <div className="field-row">
            <label className="field-label" style={{ width: 140 }}>显示系统通知</label>
            <Toggle
              checked={notifications.enabled}
              onChange={enabled => onUpdate({ notifications: { ...notifications, enabled } })}
              label={notifications.enabled
                ? `已开启（${enabledCategoryCount}/${NOTIFICATION_CATEGORIES.length} 类）`
                : '已关闭，所有系统通知都不再弹出'}
            />
          </div>
          {NOTIFICATION_CATEGORIES.map(category => (
            <div className="field-row" key={category.id}>
              <label className="field-label" style={{ width: 140, paddingLeft: 'var(--space-md)' }}>{category.label}</label>
              <Toggle
                checked={notifications.categories[category.id]}
                disabled={!notifications.enabled}
                onChange={enabled => setNotificationCategory(category.id, enabled)}
                label={category.description}
              />
            </div>
          ))}
          <div className="text-sm text-tertiary" style={{ paddingLeft: 140, lineHeight: 1.6 }}>
            {'关闭某一类后，这类操作不再弹出系统通知，应用内的提示照常显示。'
              + '例如只关闭「连点器」，录制和脚本回放的通知会继续保留；「失败与警告」单独控制，方便在游戏里知道快捷键为什么没生效。'}
            {canOpenSystemNotificationSettings && '也可以在 Windows「设置 → 系统 → 通知」里找到 KeyMouse Studio，调整横幅、提示音或整体关闭。'}
          </div>
          {canOpenSystemNotificationSettings && (
            <div style={{ paddingLeft: 140 }}>
              <Button size="sm" variant="ghost" onClick={openSystemNotificationSettings}>打开 Windows 通知设置</Button>
            </div>
          )}
        </div>
      </div>

      {/* 系统模式：正式包强制 real，仅开发环境可切换 Mock */}
      <div className="panel" data-qoder-id="qel-panel-5a648266" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-panel-5a648266&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;panel&quot;,&quot;loc&quot;:{&quot;line&quot;:109,&quot;column&quot;:7}}">
        <div className="panel-header" data-qoder-id="qel-panel-header-76c85b37" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-panel-header-76c85b37&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;panel-header&quot;,&quot;loc&quot;:{&quot;line&quot;:110,&quot;column&quot;:9}}">
          <span className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }} data-qoder-id="qel-panel-title-38d1c855" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-panel-title-38d1c855&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;panel-title&quot;,&quot;loc&quot;:{&quot;line&quot;:111,&quot;column&quot;:11}}">
            <Cpu size={14}  data-qoder-id="qel-cpu-ac05d147" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-cpu-ac05d147&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;cpu&quot;,&quot;loc&quot;:{&quot;line&quot;:112,&quot;column&quot;:13}}"/> 系统
          </span>
        </div>
        {isMockModeAllowed() ? (
          <div className="field-row" data-qoder-id="qel-field-row-c80d118c" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-field-row-c80d118c&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;field-row&quot;,&quot;loc&quot;:{&quot;line&quot;:115,&quot;column&quot;:9}}">
            <label className="field-label" style={{ width: 140 }} data-qoder-id="qel-field-label-caef27a2" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-field-label-caef27a2&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;field-label&quot;,&quot;loc&quot;:{&quot;line&quot;:116,&quot;column&quot;:11}}">运行模式</label>
            <Select
              value={settings.serviceMode}
              onChange={e => onUpdate({ serviceMode: e.target.value as 'mock' | 'real' })}
              style={{ width: 160 }}
             data-qoder-id="qel-select-239c8d70" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-select-239c8d70&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;select&quot;,&quot;loc&quot;:{&quot;line&quot;:117,&quot;column&quot;:11}}">
              <option value="mock" data-qoder-id="qel-option-d68e4bf1" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-option-d68e4bf1&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;option&quot;,&quot;loc&quot;:{&quot;line&quot;:122,&quot;column&quot;:13}}">Mock（模拟）</option>
              <option value="real" data-qoder-id="qel-option-d38e4738" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-option-d38e4738&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;option&quot;,&quot;loc&quot;:{&quot;line&quot;:123,&quot;column&quot;:13}}">Real（真实）</option>
            </Select>
            <span className="badge" style={{ color: mode === 'real' ? 'var(--color-running)' : 'var(--color-paused)' }} data-qoder-id="qel-badge-728545c6" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-badge-728545c6&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;badge&quot;,&quot;loc&quot;:{&quot;line&quot;:125,&quot;column&quot;:11}}">
              当前为 {mode === 'mock' ? 'Mock' : 'Real'} 模式
            </span>
          </div>
        ) : null}
        {canSetCloseBehavior && (
          <div className="field-row" style={{ marginTop: 'var(--space-sm)' }}>
            <label className="field-label" style={{ width: 140 }}>关闭主窗口时</label>
            <Select value={closeBehavior} onChange={e => changeCloseBehavior(e.target.value as CloseBehavior)} style={{ width: 160 }}>
              <option value="ask">每次询问</option>
              <option value="tray">最小化到托盘</option>
              <option value="quit">退出程序</option>
            </Select>
            <span className="text-sm text-tertiary">最小化到托盘后，快捷键和定时任务继续工作</span>
          </div>
        )}
        <p className="text-sm text-tertiary mt-sm" style={{ paddingLeft: isMockModeAllowed() ? 140 : 0 }} data-qoder-id="qel-text-sm-4c0f698a" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-text-sm-4c0f698a&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;text-sm&quot;,&quot;loc&quot;:{&quot;line&quot;:129,&quot;column&quot;:9}}">
          输入能力：{capabilities?.input.status === 'available' ? '可用' : '不可用'} · 全局热键：{hotkey?.registered ? `${hotkey.key} 已配置${hotkey.available ? '' : '（占用状态未知）'}` : '不可用'}
          {mode === 'real' && !capabilities ? ' · 服务未就绪' : ''}
        </p>
      </div>

      <div className="panel">
        <div className="panel-header">
          <span className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
            <Keyboard size={14} /> 全局快捷键
          </span>
          <Button size="sm" variant="secondary" onClick={applySuggestions}>应用推荐配置</Button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
          {renderHotkeyRow('recordStartHotkey', '开始录制')}
          {renderHotkeyRow('recordStopHotkey', '停止录制')}
          {renderHotkeyRow('playbackStartHotkey', '开始回放')}
          {renderHotkeyRow('playbackStopHotkey', '停止回放')}
          {renderHotkeyRow('clickerToggleHotkey', '连点器 开始/停止')}
          {renderHotkeyRow('pauseToggleHotkey', '暂停 / 继续')}
          <div className="text-sm text-tertiary" style={{ paddingLeft: 140, lineHeight: 1.6 }}>
            默认为空。推荐：{HOTKEY_SUGGESTIONS.map(item => `${item.label} ${item.value}`).join(' · ')}。
            可自定义任意功能键或 Ctrl/Alt/Shift 组合；请勿与急停热键冲突。桌面版中这些快捷键在任何窗口都可触发。
            连点器开关使用连点器页面最近一次的设置，按下立即开始（不倒计时），再按一次停止。
            暂停 / 继续对正在运行的连点、定时、录制和回放都有效。
            单个脚本的快捷键可在「脚本」页面的列表中设置。
          </div>
        </div>
      </div>

      {/* 录制选项 */}
      <div className="panel" data-qoder-id="qel-panel-df67925c" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-panel-df67925c&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;panel&quot;,&quot;loc&quot;:{&quot;line&quot;:135,&quot;column&quot;:7}}">
        <div className="panel-header" data-qoder-id="qel-panel-header-81c3ef5a" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-panel-header-81c3ef5a&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;panel-header&quot;,&quot;loc&quot;:{&quot;line&quot;:136,&quot;column&quot;:9}}">
          <span className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }} data-qoder-id="qel-panel-title-c7ca5aad" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-panel-title-c7ca5aad&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;panel-title&quot;,&quot;loc&quot;:{&quot;line&quot;:137,&quot;column&quot;:11}}">
            <MousePointerClick size={14}  data-qoder-id="qel-mousepointerclick-d84dc809" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-mousepointerclick-d84dc809&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;mousepointerclick&quot;,&quot;loc&quot;:{&quot;line&quot;:138,&quot;column&quot;:13}}"/> 录制选项
          </span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }} data-qoder-id="qel-div-ad4f4842" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-div-ad4f4842&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;div&quot;,&quot;loc&quot;:{&quot;line&quot;:141,&quot;column&quot;:9}}">
          <div className="field-row" data-qoder-id="qel-field-row-5814b001" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-field-row-5814b001&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;field-row&quot;,&quot;loc&quot;:{&quot;line&quot;:142,&quot;column&quot;:11}}">
            <label className="field-label" style={{ width: 140 }} data-qoder-id="qel-field-label-c4ddd50f" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-field-label-c4ddd50f&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;field-label&quot;,&quot;loc&quot;:{&quot;line&quot;:143,&quot;column&quot;:13}}">录制鼠标移动</label>
            <Toggle
              checked={settings.recordMouseMove}
              onChange={v => onUpdate({ recordMouseMove: v })}
              label={settings.recordMouseMove ? '已开启' : '已关闭'}
             data-qoder-id="qel-toggle-9504a871" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-toggle-9504a871&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;toggle&quot;,&quot;loc&quot;:{&quot;line&quot;:144,&quot;column&quot;:13}}"/>
          </div>
          <div className="field-row" data-qoder-id="qel-field-row-5514ab48" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-field-row-5514ab48&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;field-row&quot;,&quot;loc&quot;:{&quot;line&quot;:150,&quot;column&quot;:11}}">
            <label className="field-label" style={{ width: 140 }} data-qoder-id="qel-field-label-c7ddd9c8" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-field-label-c7ddd9c8&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;field-label&quot;,&quot;loc&quot;:{&quot;line&quot;:151,&quot;column&quot;:13}}">最小记录间隔</label>
            <Input
              type="number"
              variant="number"
              value={settings.minRecordInterval}
              onChange={e => onUpdate({ minRecordInterval: Math.max(10, +e.target.value) })}
              style={{ width: 80 }}
              min={10}
              max={1000}
             data-qoder-id="qel-input-4eefb2c8" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-input-4eefb2c8&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;input&quot;,&quot;loc&quot;:{&quot;line&quot;:152,&quot;column&quot;:13}}"/>
            <span className="text-sm text-tertiary" data-qoder-id="qel-text-sm-55bcf192" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-text-sm-55bcf192&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;text-sm&quot;,&quot;loc&quot;:{&quot;line&quot;:161,&quot;column&quot;:13}}">毫秒</span>
          </div>
        </div>
      </div>

      {/* 回放选项 */}
      <div className="panel" data-qoder-id="qel-panel-e3588e1e" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-panel-e3588e1e&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;panel&quot;,&quot;loc&quot;:{&quot;line&quot;:167,&quot;column&quot;:7}}">
        <div className="panel-header" data-qoder-id="qel-panel-header-69c60829" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-panel-header-69c60829&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;panel-header&quot;,&quot;loc&quot;:{&quot;line&quot;:168,&quot;column&quot;:9}}">
          <span className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }} data-qoder-id="qel-panel-title-adcc7056" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-panel-title-adcc7056&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;panel-title&quot;,&quot;loc&quot;:{&quot;line&quot;:169,&quot;column&quot;:11}}">
            <Play size={14}  data-qoder-id="qel-play-6f5f7386" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-play-6f5f7386&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;play&quot;,&quot;loc&quot;:{&quot;line&quot;:170,&quot;column&quot;:13}}"/> 回放选项
          </span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }} data-qoder-id="qel-div-2b4c3d05" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-div-2b4c3d05&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;div&quot;,&quot;loc&quot;:{&quot;line&quot;:173,&quot;column&quot;:9}}">
          <div className="field-row" data-qoder-id="qel-field-row-54126b1e" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-field-row-54126b1e&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;field-row&quot;,&quot;loc&quot;:{&quot;line&quot;:174,&quot;column&quot;:11}}">
            <label className="field-label" style={{ width: 140 }} data-qoder-id="qel-field-label-c6e016cc" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-field-label-c6e016cc&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;field-label&quot;,&quot;loc&quot;:{&quot;line&quot;:175,&quot;column&quot;:13}}">默认速度倍率</label>
            <Select
              value={String(settings.defaultSpeedMultiplier)}
              onChange={e => onUpdate({ defaultSpeedMultiplier: +e.target.value })}
              style={{ width: 120 }}
             data-qoder-id="qel-select-b3975ff2" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-select-b3975ff2&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;select&quot;,&quot;loc&quot;:{&quot;line&quot;:176,&quot;column&quot;:13}}">
              <option value="0.5" data-qoder-id="qel-option-4e938607" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-option-4e938607&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;option&quot;,&quot;loc&quot;:{&quot;line&quot;:181,&quot;column&quot;:15}}">0.5x</option>
              <option value="1" data-qoder-id="qel-option-579a4ff7" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-option-579a4ff7&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;option&quot;,&quot;loc&quot;:{&quot;line&quot;:182,&quot;column&quot;:15}}">1x（正常）</option>
              <option value="2" data-qoder-id="qel-option-569a4e64" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-option-569a4e64&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;option&quot;,&quot;loc&quot;:{&quot;line&quot;:183,&quot;column&quot;:15}}">2x（快速）</option>
              <option value="5" data-qoder-id="qel-option-599a531d" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-option-599a531d&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;option&quot;,&quot;loc&quot;:{&quot;line&quot;:184,&quot;column&quot;:15}}">5x（极速）</option>
            </Select>
          </div>
          <div className="field-row" data-qoder-id="qel-field-row-c919df12" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-field-row-c919df12&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;field-row&quot;,&quot;loc&quot;:{&quot;line&quot;:187,&quot;column&quot;:11}}">
            <label className="field-label" style={{ width: 140 }} data-qoder-id="qel-field-label-47e32076" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-field-label-47e32076&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;field-label&quot;,&quot;loc&quot;:{&quot;line&quot;:188,&quot;column&quot;:13}}">默认循环次数</label>
            <Input
              type="number"
              variant="number"
              value={settings.defaultLoopTimes}
              onChange={e => onUpdate({ defaultLoopTimes: Math.max(1, +e.target.value) })}
              style={{ width: 80 }}
              min={1}
             data-qoder-id="qel-input-deea854a" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-input-deea854a&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;input&quot;,&quot;loc&quot;:{&quot;line&quot;:189,&quot;column&quot;:13}}"/>
            <span className="text-sm text-tertiary" data-qoder-id="qel-text-sm-51baacaf" data-qoder-source="{&quot;qoderId&quot;:&quot;qel-text-sm-51baacaf&quot;,&quot;filePath&quot;:&quot;react-vite/src/pages/Settings.tsx&quot;,&quot;componentName&quot;:&quot;Settings&quot;,&quot;elementRole&quot;:&quot;text-sm&quot;,&quot;loc&quot;:{&quot;line&quot;:197,&quot;column&quot;:13}}">次</span>
          </div>
        </div>
      </div>
    </div>
  );
}
