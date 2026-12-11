import { useState, useRef } from 'react';
import { Upload, X, Loader2, Image } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

interface PhotoUploadProps {
  albumId: string;
  userId: string;
  onUploadComplete: () => void;
}

export default function PhotoUpload({ albumId, userId, onUploadComplete }: PhotoUploadProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragCounterRef = useRef(0);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    addFiles(selectedFiles);
  };

  const addFiles = (selectedFiles: File[]) => {
    const imageFiles = selectedFiles.filter((file) =>
      file.type.startsWith('image/')
    );
    if (imageFiles.length > 0) {
      setFiles((prev) => [...prev, ...imageFiles]);
      setError(null);
    } else if (selectedFiles.length > 0) {
      setError('Bitte nur Bilddateien auswählen (JPG, PNG, GIF, WebP)');
    }
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current++;
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current--;
    if (dragCounterRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    dragCounterRef.current = 0;

    const droppedFiles = Array.from(e.dataTransfer.files);
    addFiles(droppedFiles);
  };

  const handleUpload = async () => {
    if (!supabase || files.length === 0) return;

    setUploading(true);
    setError(null);
    setProgress(0);

    try {
      // Neue Fotos vor den vorhandenen einsortieren (auch bei manueller Reihenfolge)
      const { data: first } = await supabase.
      from('photos').
      select('sort_order').
      eq('album_id', albumId).
      order('sort_order', { ascending: true }).
      limit(1).
      maybeSingle();
      let nextSortOrder = (first?.sort_order ?? 0) - files.length;

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const fileExt = file.name.split('.').pop();
        const fileName = `${albumId}/${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;

        // Upload to storage
        const { error: uploadError } = await supabase.storage.
        from('photos').
        upload(fileName, file);

        if (uploadError) throw uploadError;

        // Create database record
        const { error: dbError } = await supabase.
        from('photos').
        insert({
          album_id: albumId,
          file_path: fileName,
          file_name: file.name,
          file_size: file.size,
          mime_type: file.type,
          uploaded_by: userId,
          sort_order: nextSortOrder++
        });

        if (dbError) throw dbError;

        setProgress((i + 1) / files.length * 100);
      }

      setFiles([]);
      setIsOpen(false);
      onUploadComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fehler beim Hochladen');
    } finally {
      setUploading(false);
    }
  };

  if (!isOpen) {
    return (
      <button data-ev-id="ev_06b14ef0a3"
      onClick={() => setIsOpen(true)}
      className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground font-medium rounded-lg hover:bg-primary-muted transition-colors">

				<Upload className="w-4 h-4" />
				Fotos hochladen
			</button>);

  }

  return (
    <div data-ev-id="ev_63b7edcd83" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
			<div data-ev-id="ev_cacda6e5d6" className="bg-surface border border-border rounded-xl w-full max-w-lg p-6">
				<div data-ev-id="ev_8057d99054" className="flex items-center justify-between mb-6">
					<h2 data-ev-id="ev_e2d3aeb7ff" className="text-xl font-semibold text-text">Fotos hochladen</h2>
					<button data-ev-id="ev_3983f6b4a5"
          onClick={() => {
            setIsOpen(false);
            setFiles([]);
            setError(null);
          }}
          className="p-2 text-text-muted hover:text-text transition-colors">

						<X className="w-5 h-5" />
					</button>
				</div>

				{error &&
        <div data-ev-id="ev_af2c4b70d0" className="bg-destructive/10 border border-destructive/30 text-destructive rounded-lg p-3 mb-4 text-sm">
						{error}
					</div>
        }

				{/* Drop zone */}
				<div data-ev-id="ev_dd95d9e081"
        onClick={() => fileInputRef.current?.click()}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-all mb-4 ${
          isDragging 
            ? 'border-primary bg-primary/10 scale-[1.02]' 
            : 'border-border hover:border-primary/50'
        }`}>

					<Upload className={`w-10 h-10 mx-auto mb-3 transition-colors ${isDragging ? 'text-primary' : 'text-text-muted'}`} />
					<p data-ev-id="ev_be64accc89" className="text-text mb-1">
            {isDragging ? 'Dateien hier ablegen' : 'Fotos hierher ziehen oder klicken'}
          </p>
					<p data-ev-id="ev_ab1d38db4d" className="text-text-subtle text-sm">JPG, PNG, GIF, WebP</p>
					<input data-ev-id="ev_04156dcc1a"
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleFileSelect}
          className="hidden" />

				</div>

				{/* Selected files */}
				{files.length > 0 &&
        <div data-ev-id="ev_a14d39b101" className="mb-4">
						<p data-ev-id="ev_94d85c9513" className="text-text-muted text-sm mb-2">{files.length} Datei(en) ausgewählt</p>
						<div data-ev-id="ev_2a0f6aa119" className="flex flex-wrap gap-2 max-h-32 overflow-y-auto">
							{files.map((file, index) =>
            <div data-ev-id="ev_80fc6576db"
            key={index}
            className="flex items-center gap-2 bg-muted rounded-lg px-3 py-1.5 text-sm">

									<Image className="w-4 h-4 text-text-muted" />
									<span data-ev-id="ev_6e4709e142" className="text-text truncate max-w-[150px]">{file.name}</span>
									<button data-ev-id="ev_8c61ed4a52"
              onClick={(e) => {
                e.stopPropagation();
                removeFile(index);
              }}
              className="text-text-muted hover:text-destructive transition-colors">

										<X className="w-4 h-4" />
									</button>
								</div>
            )}
						</div>
					</div>
        }

				{/* Progress bar */}
				{uploading &&
        <div data-ev-id="ev_a8eb49889c" className="mb-4">
						<div data-ev-id="ev_fceca45e32" className="h-2 bg-muted rounded-full overflow-hidden">
							<div data-ev-id="ev_0e843aac70"
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${progress}%` }} />

						</div>
						<p data-ev-id="ev_d3a631343b" className="text-text-muted text-sm mt-1 text-center">
							{Math.round(progress)}% hochgeladen
						</p>
					</div>
        }

				{/* Actions */}
				<div data-ev-id="ev_8f648bf7dc" className="flex gap-3">
					<button data-ev-id="ev_cc6c835ab5"
          onClick={() => {
            setIsOpen(false);
            setFiles([]);
            setError(null);
          }}
          disabled={uploading}
          className="flex-1 py-3 bg-secondary text-secondary-foreground font-medium rounded-lg hover:bg-surface-hover transition-colors disabled:opacity-50">

						Abbrechen
					</button>
					<button data-ev-id="ev_36bf40e34c"
          onClick={handleUpload}
          disabled={uploading || files.length === 0}
          className="flex-1 py-3 bg-primary text-primary-foreground font-medium rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2">

						{uploading ?
            <>
								<Loader2 className="w-4 h-4 animate-spin" />
								Lade hoch...
							</> :

            <>
								<Upload className="w-4 h-4" />
								Hochladen
							</>
            }
					</button>
				</div>
			</div>
		</div>);

}