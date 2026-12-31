import { useEffect, useState } from 'react';
import type { useI18n } from '../../../i18n/I18nProvider';
import type { DashboardSection, SceneKey, SceneRunState } from '../../../types/dashboardModels';
import type { MockEntityStateMap } from '../../../types/ha';

const SCENE_SCRIPT_START_GRACE_MS = 5000;

type SceneExecutionOptions = {
  isEditMode: boolean;
  isHaConnected: boolean;
  haStates: MockEntityStateMap;
  callHaService: (domain: string, service: string, data: Record<string, unknown>) => Promise<boolean>;
  addNotification: (type: 'warning' | 'alert', message: string) => void;
  t: ReturnType<typeof useI18n>['t'];
};

export function useSceneExecution({
  isEditMode, isHaConnected, haStates, callHaService, addNotification, t,
}: SceneExecutionOptions) {
  const [runningSceneBySectionId, setRunningSceneBySectionId] = useState<Partial<Record<string, SceneRunState>>>({});

  useEffect(() => {
    if (!isHaConnected) {
      setRunningSceneBySectionId((current) =>
        Object.keys(current).length > 0 ? {} : current,
      );
      return;
    }

    setRunningSceneBySectionId((current) => {
      if (Object.keys(current).length === 0) {
        return current;
      }

      const now = Date.now();
      let changed = false;
      const next: Partial<Record<string, SceneRunState>> = { ...current };

      Object.entries(current).forEach(([sectionId, runningScene]) => {
        if (!runningScene || runningScene.actionType !== 'script' || !runningScene.scriptEntityId) {
          return;
        }

        const scriptState = haStates[runningScene.scriptEntityId]?.state?.toLowerCase().trim() ?? '';
        const isScriptRunning = scriptState === 'on' || scriptState === 'running' || scriptState === 'triggered';

        if (isScriptRunning) {
          if (!runningScene.observedRunning) {
            next[sectionId] = {
              ...runningScene,
              observedRunning: true,
            };
            changed = true;
          }
          return;
        }

        if (runningScene.observedRunning) {
          delete next[sectionId];
          changed = true;
          return;
        }

        if (now - runningScene.startedAt > SCENE_SCRIPT_START_GRACE_MS) {
          delete next[sectionId];
          changed = true;
        }
      });

      return changed ? next : current;
    });
  }, [haStates, isHaConnected]);

  /** False when Home Assistant refused the call, so that the card does not read as in place. */
  const triggerSceneAction = async (section: DashboardSection, sceneId: SceneKey): Promise<boolean | void> => {
    let failed = false;
    if (isEditMode || section.kind !== 'scenes') {
      return;
    }
    if (runningSceneBySectionId[section.id]) {
      return;
    }

    const sceneLabel = section.sceneLabels?.[sceneId]?.trim() || sceneId.replace(/-/g, ' ');
    if (!isHaConnected) {
      addNotification('warning', 'Connetti Home Assistant per eseguire le azioni delle scene.');
      return;
    }

    const actionConfig = section.sceneActions?.[sceneId];
    const actionType = actionConfig?.type === 'service' ? 'service' : 'script';

    if (actionType === 'service') {
      const configuredService = actionConfig?.service?.trim() ?? '';
      const dotIndex = configuredService.indexOf('.');
      if (!configuredService || dotIndex <= 0 || dotIndex === configuredService.length - 1) {
        addNotification(
          'warning',
          `Servizio non valido per la scena "${sceneLabel}". Usa formato dominio.servizio (es. light.turn_on).`,
        );
        return;
      }

      const domain = configuredService.slice(0, dotIndex);
      const service = configuredService.slice(dotIndex + 1);
      const payloadText = actionConfig?.payloadJson?.trim() ?? '';
      let serviceData: Record<string, unknown> = {};

      if (payloadText.length > 0) {
        try {
          const parsedPayload = JSON.parse(payloadText);
          if (!parsedPayload || typeof parsedPayload !== 'object' || Array.isArray(parsedPayload)) {
            addNotification('alert', `Payload JSON non valido per la scena "${sceneLabel}".`);
            return;
          }
          serviceData = { ...(parsedPayload as Record<string, unknown>) };
        } catch {
          addNotification('alert', `Payload JSON non valido per la scena "${sceneLabel}".`);
          return;
        }
      }

      const configuredEntityId = actionConfig?.entityId?.trim();
      if (configuredEntityId.length && serviceData.entity_id === undefined) {
        serviceData.entity_id = configuredEntityId;
      }

      const startedAt = Date.now();
      setRunningSceneBySectionId((current) => ({
        ...current,
        [section.id]: {
          sceneId,
          startedAt,
          actionType: 'service',
        },
      }));
      let serviceOk = false;
      try {
        serviceOk = await callHaService(domain, service, serviceData);
      } finally {
        setRunningSceneBySectionId((current) => {
          const runningScene = current[section.id];
          if (!runningScene || runningScene.sceneId !== sceneId) {
            return current;
          }
          const next = { ...current };
          delete next[section.id];
          return next;
        });
      }
      if (!serviceOk) {
        addNotification('alert', `Azione scena "${sceneLabel}" non riuscita.`);
      }
      return serviceOk;
    }

    const configuredScript = actionConfig?.scriptEntityId?.trim() ?? section.sceneScripts?.[sceneId]?.trim() ?? '';
    if (!configuredScript) {
      addNotification('warning', t('home.scene.noScript', { scene: sceneLabel }));
      return;
    }

    const scriptEntityId = configuredScript.startsWith('script.') ? configuredScript : `script.${configuredScript}`;
    const startedAt = Date.now();
    setRunningSceneBySectionId((current) => ({
      ...current,
      [section.id]: {
        sceneId,
        startedAt,
        actionType: 'script',
        scriptEntityId,
        observedRunning: false,
      },
    }));
    let scriptOk = false;
    scriptOk = await callHaService('script', 'turn_on', { entity_id: scriptEntityId });
    if (!scriptOk) failed = true;
    if (!scriptOk) {
      setRunningSceneBySectionId((current) => {
        const runningScene = current[section.id];
        if (!runningScene || runningScene.sceneId !== sceneId) {
          return current;
        }
        const next = { ...current };
        delete next[section.id];
        return next;
      });
      addNotification('alert', `Esecuzione scena "${sceneLabel}" non riuscita.`);
    }
    return !failed;
  };

  return { runningSceneBySectionId, triggerSceneAction };
}
