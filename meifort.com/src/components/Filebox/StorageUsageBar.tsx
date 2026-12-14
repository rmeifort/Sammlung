import { AlertTriangle, HardDrive } from 'lucide-react';
import { formatFileSize } from './format';

/** Feste Leiste unten in der Filebox: belegter Speicher, Warnung ab 70 % bzw. 90 % */
export default function StorageUsageBar({ used, limit, fileCount }: {used: number;limit: number;fileCount: number;}) {
  const totalStorageUsed = used;
  const STORAGE_LIMIT = limit;
  const totalFileCount = fileCount;
  const usagePercent = totalStorageUsed / STORAGE_LIMIT;
    const isWarning = usagePercent > 0.7 && usagePercent <= 0.9;
    const isCritical = usagePercent > 0.9;

    return (
      <div
        className={`fixed bottom-0 left-0 right-0 z-30 backdrop-blur-sm border-t px-3 sm:px-6 py-2 sm:py-3 transition-colors ${
        isCritical ? 'bg-destructive/10 border-destructive/30' :
        isWarning ? 'bg-yellow-500/10 border-yellow-500/30' :
        'bg-surface/95 border-border'}`
        }>

        <div className="max-w-6xl mx-auto flex items-center gap-2 sm:gap-4">
          {/* Icon with warning state */}
          <div className={`flex items-center gap-1.5 sm:gap-2 ${
          isCritical ? 'text-destructive-text' :
          isWarning ? 'text-yellow-600' :
          'text-text-muted'}`
          }>
            {isCritical ?
            <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5 animate-pulse" /> :
            isWarning ?
            <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5" /> :

            <HardDrive className="w-4 h-4 sm:w-5 sm:h-5" />
            }
            <span className="text-xs sm:text-sm font-medium hidden sm:inline">
              {isCritical ? 'Speicher fast voll!' : isWarning ? 'Speicher knapp' : 'Speicher'}
            </span>
          </div>
          
          {/* Progress bar */}
          <div className="flex-1 max-w-xs sm:max-w-md">
            <div className="h-2 sm:h-2.5 bg-muted rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                isCritical ? 'bg-destructive' :
                isWarning ? 'bg-yellow-500' :
                'bg-primary'}`
                }
                style={{ width: `${Math.min(usagePercent * 100, 100)}%` }} />

            </div>
          </div>
          
          {/* Usage text - compact on mobile */}
          <div className={`text-xs sm:text-sm whitespace-nowrap ${
          isCritical ? 'text-destructive-text font-semibold' :
          isWarning ? 'text-yellow-600 font-medium' :
          'text-text-muted'}`
          }>
            <span className={isCritical || isWarning ? '' : 'font-semibold text-text'}>
              {formatFileSize(totalStorageUsed)}
            </span>
            <span className="mx-0.5 sm:mx-1">/</span>
            <span>{formatFileSize(STORAGE_LIMIT)}</span>
          </div>
          
          {/* File count - hidden on mobile */}
          <div className="text-xs text-text-muted hidden lg:block">
            {totalFileCount} {totalFileCount === 1 ? 'Datei' : 'Dateien'}
          </div>
          
          {/* Critical warning badge on mobile */}
          {isCritical &&
          <div className="sm:hidden px-2 py-0.5 bg-destructive text-white text-xs font-bold rounded-full animate-pulse">
              Voll!
            </div>
          }
        </div>
      </div>);
}
