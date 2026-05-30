import * as vscode from 'vscode';
import {
  MODEL_OPTIONS, MODE_OPTIONS, TERMINAL_OPTIONS,
  setGlobalModel, setMode, setTerminalMode,
  currentModel, currentMode, currentTerminalMode, modelLabel, currentAccount,
  remoteControlOn, setRemoteControl,
  currentAnthropicAccount, anthropicAccounts
} from './config';
import { launchClaude, launchInSession, launchAccountSwap } from '../rituals/runner';

/** The cog menu — Claude account, model, permission mode, terminal mode. */
export async function openConfigMenu(): Promise<void> {
  const account = currentAccount() || 'not signed in';
  const pick = await vscode.window.showQuickPick(
    [
      { label: '$(server) Model', description: modelLabel(currentModel()), id: 'model' },
      { label: '$(shield) Permission mode', description: currentMode(), id: 'mode' },
      { label: '$(terminal) Terminal mode', description: currentTerminalMode(), id: 'terminal' },
      { label: '$(broadcast) Remote control', description: remoteControlOn() ? 'on' : 'off', id: 'remote' },
      { label: '', kind: vscode.QuickPickItemKind.Separator, id: 'sep-claude' },
      { label: '$(target) Set a session goal', description: '/goal', id: 'goal' },
      { label: '$(check-all) Fewer permission prompts', description: '/fewer-permission-prompts', id: 'fewerperms' },
      { label: '$(clock) Schedule work', description: '/schedule', id: 'schedule' },
      { label: '', kind: vscode.QuickPickItemKind.Separator, id: 'sep-auth' },
      { label: '$(arrow-swap) Swap account', description: currentAnthropicAccount() || 'not signed in', id: 'swap' },
      { label: '$(account) Login', description: account, id: 'login' },
      { label: '$(sign-out) Logout', id: 'logout' },
      { label: '$(info) Auth status', id: 'status' }
    ],
    { title: 'AIOS Glass — Config', placeHolder: 'Account · model · mode · terminal' }
  );
  if (!pick) return;

  switch (pick.id) {
    case 'model': {
      const m = await vscode.window.showQuickPick(
        MODEL_OPTIONS.map((o) => ({ label: o.label, value: o.value })),
        { title: 'Default model — writes ~/.claude/settings.json' }
      );
      if (m) await setGlobalModel(m.value);
      return;
    }
    case 'mode': {
      const m = await vscode.window.showQuickPick(MODE_OPTIONS, {
        title: 'Permission mode — writes permissions.defaultMode'
      });
      if (m) await setMode(m);
      return;
    }
    case 'terminal': {
      const m = await vscode.window.showQuickPick(TERMINAL_OPTIONS, {
        title: 'Terminal mode — where rituals/actions run'
      });
      if (m) await setTerminalMode(m);
      return;
    }
    case 'remote': {
      const choice = await vscode.window.showQuickPick(['on', 'off'], {
        title: 'Remote control — append --remote-control to Glass launches'
      });
      if (choice) await setRemoteControl(choice === 'on');
      return;
    }
    case 'goal': return launchInSession('/goal');
    case 'fewerperms': return launchInSession('/fewer-permission-prompts');
    case 'schedule': return launchInSession('/schedule');
    case 'swap': {
      const cur = currentAnthropicAccount();
      const others = anthropicAccounts().filter((a) => a && a !== cur);
      if (!others.length) {
        void vscode.window.showInformationMessage(`Only one Anthropic account is configured${cur ? ` (${cur})` : ''}. Add more under USER.md → ## Anthropic accounts.`);
        return;
      }
      const pick = await vscode.window.showQuickPick(others, {
        title: `Swap account — now: ${cur || 'unknown'}`,
        placeHolder: 'Switch to… (silent — claude-switch)'
      });
      if (pick) await launchAccountSwap(pick);
      return;
    }
    case 'login': return launchClaude('auth login');
    case 'logout': return launchClaude('auth logout');
    case 'status': return launchClaude('auth status');
  }
}
