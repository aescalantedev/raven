import { FolderOpen, LayoutGrid, Loader2, Upload, X } from "lucide-react";
import { PanelCard } from "../../../core/components/PanelCard";
import type { CategoryTab } from "../hooks/useAppsManager";

interface AppsSidebarPaneProps {
  counts: { all: number; user: number; system: number; disabled: number };
  categoryTab: CategoryTab;
  onSelectCategory: (tab: CategoryTab) => void;
  deviceLabel: string | null;
  selectedSerial: string | null;
  canInstall: boolean;
  selectedApkPath: string | null;
  selectedApkFileName: string | null;
  isInstallingApk: boolean;
  onPickApk: () => void;
  onClearApk: () => void;
  onInstallApk: () => void;
}

export function AppsSidebarPane({
  counts,
  categoryTab,
  onSelectCategory,
  deviceLabel,
  selectedSerial,
  canInstall,
  selectedApkPath,
  selectedApkFileName,
  isInstallingApk,
  onPickApk,
  onClearApk,
  onInstallApk,
}: AppsSidebarPaneProps) {
  const categories: { id: CategoryTab; label: string; count: number }[] = [
    { id: "all", label: "Todas las aplicaciones", count: counts.all },
    { id: "user", label: "Instaladas por usuario", count: counts.user },
    { id: "system", label: "Aplicaciones del sistema", count: counts.system },
    { id: "disabled", label: "Deshabilitadas", count: counts.disabled },
  ];

  return (
    <div className="col-span-3 flex flex-col gap-3.5 min-h-0 min-w-0">
      <PanelCard
        title="Categorías de paquetes"
        icon={<LayoutGrid className="w-4 h-4" />}
        bodyClassName="flex flex-col gap-1.5"
      >
        {categories.map((tab) => {
          const active = categoryTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectCategory(tab.id)}
              className={`w-full px-3 py-2 rounded-2xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                active
                  ? "bg-m3-primary-container border-m3-primary/40 text-m3-on-primary-container font-semibold"
                  : "bg-m3-surface-container-high/70 hover:bg-m3-surface-container-high border-m3-outline-variant/50 text-m3-on-surface-variant hover:text-m3-on-surface"
              }`}
            >
              <span className="text-[12px] truncate">{tab.label}</span>
              <span
                className={`text-[11px] px-2 py-0.5 rounded-full tabular-nums ${
                  active
                    ? "bg-m3-primary text-m3-on-primary"
                    : "bg-m3-surface text-m3-on-surface-variant"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </PanelCard>

      <PanelCard
        title="Instalar APK desde PC"
        icon={<Upload className="w-4 h-4" />}
        bodyClassName="flex flex-col gap-2.5"
      >
        <p className="text-[11px] text-m3-on-surface-variant leading-relaxed">
          Selecciona un paquete{" "}
          <span className="text-m3-on-surface font-mono">.apk</span> para
          instalarlo en{" "}
          <span className="text-m3-on-surface font-medium">
            {deviceLabel ?? selectedSerial ?? "el dispositivo activo"}
          </span>
          .
        </p>

        <button
          type="button"
          onClick={onPickApk}
          disabled={!canInstall || isInstallingApk}
          className="w-full py-2 px-3 rounded-full bg-m3-surface-container-high hover:bg-m3-surface-container-highest border border-m3-outline-variant/60 disabled:opacity-45 text-[11.5px] font-medium text-m3-on-surface flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5 text-m3-primary" />
          <span>Seleccionar archivo .APK...</span>
        </button>

        {selectedApkPath ? (
          <div className="p-2.5 rounded-2xl bg-m3-surface-container-high border border-m3-outline-variant/60 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11.5px] font-semibold text-m3-on-surface truncate">
                  {selectedApkFileName}
                </div>
                <div className="text-[10px] text-m3-on-surface-variant truncate font-mono mt-0.5">
                  {selectedApkPath}
                </div>
              </div>
              {!isInstallingApk ? (
                <button
                  type="button"
                  onClick={onClearApk}
                  aria-label="Quitar APK seleccionado"
                  className="text-m3-on-surface-variant hover:text-m3-on-surface p-0.5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : null}
            </div>

            <button
              type="button"
              onClick={onInstallApk}
              disabled={isInstallingApk || !canInstall}
              className="w-full py-2 px-3 rounded-full bg-m3-primary text-m3-on-primary text-[11.5px] font-semibold flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
            >
              {isInstallingApk ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Instalando en Android...</span>
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" />
                  <span>Confirmar e instalar APK</span>
                </>
              )}
            </button>
          </div>
        ) : null}

        <div className="p-2.5 rounded-2xl bg-m3-surface/60 border border-m3-outline-variant/40 text-[10.5px] text-m3-on-surface-variant leading-relaxed">
          Se validan arquitectura ABI, SDK mínimo y firma. Conjuntos divididos (
          <span className="font-mono">.apks</span> /{" "}
          <span className="font-mono">.xapk</span>) requieren instalación multi-sesión.
        </div>
      </PanelCard>
    </div>
  );
}
