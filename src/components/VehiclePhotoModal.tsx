import React, { useEffect, useRef, useState } from 'react';
import { Camera, ImageIcon, Link2, Sparkles, Upload } from 'lucide-react';
import { saveVehiclePhoto } from '../data/firestoreService';
import { Vehicle, VehiclePhoto, VehiclePhotoMode } from '../types';
import { compressVehiclePhoto, isValidExternalImageUrl } from '../utils/image';
import { Modal } from './Modal';
import { VehicleImage } from './VehicleImage';

interface VehiclePhotoModalProps {
  open: boolean;
  uid: string;
  vehicle: Vehicle | null;
  currentPhoto?: VehiclePhoto;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const VehiclePhotoModal: React.FC<VehiclePhotoModalProps> = ({
  open,
  uid,
  vehicle,
  currentPhoto,
  onClose,
  onNotify,
}) => {
  const [mode, setMode] = useState<VehiclePhotoMode>('icon');
  const [photoData, setPhotoData] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const initialMode: VehiclePhotoMode = currentPhoto?.mode ?? 'icon';
    const initialData = currentPhoto?.mode === 'custom' ? currentPhoto.photoData : '';
    setMode(initialMode);
    setPhotoData(initialData);
    setUrlInput(/^https?:\/\//i.test(initialData) ? initialData : '');
    setError('');
  }, [open, currentPhoto, vehicle?.id]);

  if (!vehicle) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setProcessing(true);
    try {
      const compressed = await compressVehiclePhoto(file);
      setPhotoData(compressed);
      setUrlInput('');
      setMode('custom');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao processar a foto.');
    } finally {
      setProcessing(false);
    }
  };

  const handleApplyUrl = () => {
    const trimmed = urlInput.trim();
    if (!isValidExternalImageUrl(trimmed)) {
      setError('Cole um link válido começando com https:// ou http://');
      return;
    }
    setError('');
    setPhotoData(trimmed);
    setMode('custom');
  };

  const handleSave = async () => {
    if (mode === 'custom' && !photoData.trim()) {
      setError('Envie uma foto ou cole um link válido antes de salvar.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await saveVehiclePhoto(
        uid,
        vehicle.id,
        mode,
        mode === 'custom' ? photoData : '',
        Boolean(currentPhoto)
      );
      onNotify(
        mode === 'custom'
          ? 'Foto do veículo salva na nuvem.'
          : mode === 'generic'
            ? 'Ilustração padrão aplicada ao veículo.'
            : 'Cartão limpo aplicado ao veículo.'
      );
      onClose();
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      if (raw.includes('permission') || raw.includes('PERMISSION_DENIED')) {
        setError('Sem permissão para salvar a foto agora. Recarregue a página e tente novamente.');
      } else if (raw.includes('quota') || raw.includes('Quota')) {
        setError('Limite diário do banco de dados atingido. Tente novamente mais tarde.');
      } else if (raw && !raw.startsWith('{')) {
        setError(raw);
      } else {
        setError('Não foi possível salvar a foto na nuvem. Tente novamente.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Foto do veículo"
      subtitle={`${vehicle.brand} ${vehicle.model} · ${vehicle.year}`}
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        {/* Live Preview */}
        <div className="aspect-[16/9] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
          <VehicleImage
            type={vehicle.type}
            propulsion={vehicle.propulsion}
            brand={vehicle.brand}
            model={vehicle.model}
            mode={mode}
            photoData={photoData}
            alt={`${vehicle.brand} ${vehicle.model}`}
            className="h-full w-full"
          />
        </div>

        {/* Mode selector */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => {
              setMode('custom');
              setError('');
            }}
            className={`min-h-[40px] flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              mode === 'custom'
                ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Camera className="h-3.5 w-3.5 shrink-0" />
            <span>Minha foto</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('icon');
              setError('');
            }}
            className={`min-h-[40px] flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              mode === 'icon'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5 shrink-0" />
            <span>Cartão limpo</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('generic');
              setError('');
            }}
            className={`min-h-[40px] flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              mode === 'generic'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>Ilustração</span>
          </button>
        </div>

        {/* Custom photo upload / URL inputs */}
        {mode === 'custom' && (
          <div className="space-y-3">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={processing}
              onClick={() => fileRef.current?.click()}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-dashed border-teal-500/70 bg-teal-50/60 dark:bg-teal-950/25 px-4 text-sm font-medium text-teal-800 dark:text-teal-300 hover:bg-teal-100/70 dark:hover:bg-teal-950/40 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Upload className="h-4 w-4 shrink-0" />
              <span>{processing ? 'Comprimindo imagem...' : 'Enviar foto ou tirar agora'}</span>
            </button>

            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              <span>ou cole o link de uma foto</span>
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            </div>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <Link2 className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://exemplo.com/foto-do-modelo.jpg"
                  className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <button
                type="button"
                onClick={handleApplyUrl}
                className="min-h-[42px] shrink-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
              >
                Prévia
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Fotos enviadas são redimensionadas automaticamente e sincronizadas na nuvem entre PC, Android e iPhone.
            </p>
          </div>
        )}

        {mode === 'icon' && (
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Exibe um cartão limpo com o ícone do tipo do veículo, marca e modelo — sem mostrar foto de outro carro ou moto.
          </p>
        )}

        {mode === 'generic' && (
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Exibe uma imagem ilustrativa genérica da categoria (pode não representar o modelo exato cadastrado).
          </p>
        )}

        {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 px-4 text-sm text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving || processing}
            onClick={() => void handleSave()}
            className="min-h-[42px] rounded-lg bg-teal-700 px-5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Salvando...' : 'Salvar visual'}
          </button>
        </div>
      </div>
    </Modal>
  );
};
