import {
  Check,
  FolderCog,
  Palette,
  RotateCcw,
  Save,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { useState } from "react";
import { PanelCard } from "../../../core/components/PanelCard";
import {
  MATERIAL_YOU_SEEDS,
  applyMaterialYouSeed,
  getSavedMaterialYouSeed,
  type MaterialYouSeedId,
} from "../../../core/theme/materialYouSeeds";
import type { BackendHealthStatus } from "../../../services/ipc/contracts";
import type { UseAdbDevicesState } from "../../device/hooks/useAdbDevices";

interface SettingsViewProps {
  adbState: UseAdbDevicesState;
  backendHealth: BackendHealthStatus | null;
}

export function SettingsView({ adbState, backendHealth }: SettingsViewProps) {
  const [activeSeed, setActiveSeed] = useState<MaterialYouSeedId>(() =>
    getSavedMaterialYouSeed(),
  );
  const [customAdbInput, setCustomAdbInput] = useState<string>(
    adbState.adbStatus?.configuredCustomPath ?? "",
  );
  const [isSavingAdb, setIsSavingAdb] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const showFeedback = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2800);
  };

  const handleSelectSeed = (seedId: MaterialYouSeedId) => {
    const applied = applyMaterialYouSeed(seedId);
    setActiveSeed(applied.id);
    showFeedback(`Tema aplicado: ${applied.name}`);
  };

  const handleSaveAdbPath = async () => {
    setIsSavingAdb(true);
    try {
      const ok = await adbState.updateCustomAdbPath(
        customAdbInput.trim() ? customAdbInput.trim() : null,
      );
      showFeedback(
        ok
          ? "Ruta de ADB actualizada y verificada."
          : "No se pudo validar la ruta de ADB.",
      );
    } finally {
      setIsSavingAdb(false);
    }
  };

  const handleResetAdbPath = async () => {
    setIsSavingAdb(true);
    try {
      setCustomAdbInput("");
      const ok = await adbState.updateCustomAdbPath(null);
      showFeedback(
        ok
          ? "Restaurado al binario ADB integrado."
          : "No se pudo restaurar la ruta de ADB.",
      );
    } finally {
      setIsSavingAdb(false);
    }
  };

  return (
    <div className="h-full w-full overflow-y-auto raven-scroll pr-1 pb-4 flex flex-col gap-4">
      {feedback && (
        <div className="px-4 py-2.5 rounded-2xl bg-m3-primary-container text-m3-on-primary-container border border-m3-primary/30 text-[12px] font-medium flex items-center gap-2 shrink-0">
          <Check className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Material You Theme Seeds */}
      <PanelCard
        title="Apariencia Material 3 (Material You)"
        icon={<Palette className="w-4 h-4" />}
        headerRight={
          <span className="text-[11px] text-m3-on-surface-variant">
            Paleta tonal dinámica
          </span>
        }
      >
        <p className="text-[12px] text-m3-on-surface-variant mb-3.5">
          Elige una semilla de color tonal inspirada en NectarLink para adaptar botones,
          contenedores activos y acentos en toda la aplicación.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {MATERIAL_YOU_SEEDS.map((seed) => {
            const isSelected = seed.id === activeSeed;
            return (
              <button
                key={seed.id}
                type="button"
                onClick={() => handleSelectSeed(seed.id)}
                className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-m3-primary ${
                  isSelected
                    ? "bg-m3-primary-container/50 border-m3-primary text-m3-on-surface"
                    : "bg-m3-surface-container-high border-m3-outline-variant/60 hover:bg-m3-surface-container-highest text-m3-on-surface"
                }`}
              >
                <div className="flex items-center justify-between mb-2.5">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-5 h-5 rounded-full border border-white/15"
                      style={{ backgroundColor: seed.primary }}
                    />
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-white/10"
                      style={{ backgroundColor: seed.tertiary }}
                    />
                  </div>
                  {isSelected && (
                    <span className="w-5 h-5 rounded-full bg-m3-primary text-m3-on-primary flex items-center justify-center">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </div>
                <div className="text-[12.5px] font-semibold leading-tight">
                  {seed.name}
                </div>
                <div className="text-[10.5px] text-m3-on-surface-variant mt-0.5 leading-snug">
                  {seed.subtitle}
                </div>
              </button>
            );
          })}
        </div>
      </PanelCard>

      {/* ADB Binary Settings */}
      <PanelCard
        title="Motor ADB y Binarios Integrados"
        icon={<FolderCog className="w-4 h-4" />}
        headerRight={
          <span
            className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold ${
              adbState.adbStatus?.available
                ? "bg-raven-success/15 text-raven-success border border-raven-success/30"
                : "bg-m3-error-container text-m3-on-error-container border border-m3-error/30"
            }`}
          >
            {adbState.adbStatus?.available
              ? `ADB v${adbState.adbStatus.version ?? "activo"}`
              : "No disponible"}
          </span>
        }
      >
        <div className="space-y-3">
          <div className="p-3 rounded-2xl bg-m3-surface-container-high border border-m3-outline-variant/50 text-[11.5px] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-m3-on-surface-variant text-[10.5px] uppercase tracking-wider font-semibold">
                Ruta resuelta actualmente
              </div>
              <div className="font-mono text-m3-on-surface truncate mt-0.5">
                {adbState.adbStatus?.resolvedExecutablePath ?? "No detectada"}
              </div>
            </div>
            <Terminal className="w-4 h-4 text-m3-primary shrink-0" />
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={customAdbInput}
              onChange={(e) => setCustomAdbInput(e.target.value)}
              placeholder="Ruta personalizada a adb.exe (vacío para usar el integrado)"
              aria-label="Ruta personalizada de ADB"
              className="flex-1 px-3.5 py-2 rounded-2xl bg-m3-surface-container-high border border-m3-outline-variant text-[12px] text-m3-on-surface placeholder:text-m3-on-surface-variant/60 font-mono focus:outline-none focus:border-m3-primary"
            />
            <button
              type="button"
              disabled={isSavingAdb}
              onClick={() => void handleSaveAdbPath()}
              className="px-4 py-2 rounded-full bg-m3-primary text-m3-on-primary text-[12px] font-semibold flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Guardar</span>
            </button>
            <button
              type="button"
              disabled={isSavingAdb}
              onClick={() => void handleResetAdbPath()}
              className="px-4 py-2 rounded-full bg-m3-surface-container-high hover:bg-m3-surface-container-highest border border-m3-outline-variant text-m3-on-surface text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Integrado</span>
            </button>
          </div>
        </div>
      </PanelCard>

      {/* Runtime & Backend Info */}
      <PanelCard
        title="Entorno de Ejecución"
        icon={<ShieldCheck className="w-4 h-4" />}
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[12px]">
          <div className="p-3 rounded-2xl bg-m3-surface-container-high border border-m3-outline-variant/50">
            <div className="text-[10.5px] text-m3-on-surface-variant">Aplicación</div>
            <div className="font-semibold text-m3-on-surface mt-0.5">
              {backendHealth?.appName ?? "Raven"} v{backendHealth?.version ?? "0.1.0"}
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-m3-surface-container-high border border-m3-outline-variant/50">
            <div className="text-[10.5px] text-m3-on-surface-variant">Motor scrcpy</div>
            <div className="font-semibold text-m3-on-surface mt-0.5 font-mono">
              scrcpy-server v5.0.1
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-m3-surface-container-high border border-m3-outline-variant/50">
            <div className="text-[10.5px] text-m3-on-surface-variant">Dispositivos en sesión</div>
            <div className="font-semibold text-m3-on-surface mt-0.5">
              {adbState.devices.length} detectado(s)
            </div>
          </div>
        </div>
      </PanelCard>
    </div>
  );
}
