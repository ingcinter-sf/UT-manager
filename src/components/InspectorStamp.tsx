import React from 'react';

interface InspectorStampProps {
  nombre: string;
  nivel: string;
  certificacion: string;
  signatureImage?: string;
  onEditSignature?: () => void;
  showSignature?: boolean;
}

export const InspectorStamp: React.FC<InspectorStampProps> = ({
  nombre,
  nivel,
  certificacion,
  signatureImage,
  onEditSignature,
  showSignature = true,
}) => {
  return (
    <div
      onClick={onEditSignature}
      className={`relative flex flex-col items-center justify-end h-24 select-none group ${
        onEditSignature ? 'cursor-pointer' : ''
      }`}
      title={onEditSignature ? 'Haga clic para editar firma o sello del inspector' : undefined}
    >
      {/* Signature Graphic */}
      {showSignature && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none pb-4">
          {signatureImage && signatureImage.startsWith('data:image') ? (
            <img
              src={signatureImage}
              alt="Firma"
              className="max-h-16 max-w-[150px] object-contain opacity-90 transform -rotate-2"
            />
          ) : (
            /* Vector realistic engineering signature */
            <svg
              viewBox="0 0 200 70"
              className="w-40 h-16 text-blue-900 opacity-90 filter drop-shadow-sm transform -rotate-3"
            >
              <path
                d="M 20 45 C 35 15, 60 5, 75 35 C 80 50, 95 60, 110 30 C 120 10, 135 25, 140 45 C 145 60, 160 55, 180 35 M 30 35 C 70 30, 120 28, 175 32 M 50 55 C 80 48, 130 52, 165 48"
                fill="none"
                stroke="#1e3a8a"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </div>
      )}

      {/* Inspector Technical Qualification Stamp */}
      <div className="text-center text-[10px] leading-tight text-slate-900 font-sans font-semibold border-t border-slate-700/60 pt-0.5 w-44 z-10 bg-white/70 backdrop-blur-[1px]">
        <div className="font-bold tracking-tight">{nombre || 'Carlos Morelli'}</div>
        <div className="text-[9.5px] font-medium">{nivel || 'Nivel 2 Ultrasonido'}</div>
        <div className="text-[8.5px] tracking-tighter text-slate-800">
          {certificacion || 'IRAM NM ISO 9712 01/2608-R24'}
        </div>
      </div>

      {onEditSignature && (
        <span className="no-print absolute top-0 right-0 text-[9px] text-blue-600 bg-blue-50 px-1 rounded opacity-0 group-hover:opacity-100 transition-opacity">
          Editar firma
        </span>
      )}
    </div>
  );
};

export const CircularOkStamp: React.FC<{ size?: 'sm' | 'md' | 'lg'; className?: string }> = ({
  size = 'md',
  className = '',
}) => {
  const sizeClasses = {
    sm: 'w-10 h-10 text-[11px]',
    md: 'w-14 h-14 text-sm',
    lg: 'w-20 h-20 text-lg',
  };

  return (
    <div
      className={`inline-flex items-center justify-center rounded-full border-2 border-blue-700 text-blue-700 font-bold font-sans transform -rotate-12 select-none pointer-events-none opacity-90 shadow-sm ${sizeClasses[size]} ${className}`}
      style={{
        boxShadow: 'inset 0 0 2px rgba(29, 78, 216, 0.4)',
      }}
    >
      <div className="rounded-full border border-dashed border-blue-600 w-[88%] h-[88%] flex items-center justify-center">
        <span className="tracking-widest">OK</span>
      </div>
    </div>
  );
};

export const CircularRepOkStamp: React.FC<{ size?: 'sm' | 'md' | 'lg'; className?: string }> = ({
  size = 'md',
  className = '',
}) => {
  const sizeClasses = {
    sm: 'w-14 h-8 text-[9.5px]',
    md: 'w-20 h-10 text-xs',
    lg: 'w-24 h-12 text-sm',
  };

  return (
    <div
      className={`inline-flex items-center justify-center rounded border-2 border-emerald-700 text-emerald-700 font-extrabold font-sans transform -rotate-3 select-none pointer-events-none opacity-95 shadow-sm bg-emerald-50/50 ${sizeClasses[size]} ${className}`}
    >
      <div className="border border-dashed border-emerald-600 w-[90%] h-[86%] flex items-center justify-center">
        <span className="tracking-wider">REP OK</span>
      </div>
    </div>
  );
};

export const CircularRepararStamp: React.FC<{ size?: 'sm' | 'md' | 'lg'; className?: string }> = ({
  size = 'md',
  className = '',
}) => {
  const sizeClasses = {
    sm: 'w-14 h-8 text-[9.5px]',
    md: 'w-20 h-10 text-xs',
    lg: 'w-24 h-12 text-sm',
  };

  return (
    <div
      className={`inline-flex items-center justify-center rounded border-2 border-amber-600 text-amber-700 font-extrabold font-sans transform -rotate-3 select-none pointer-events-none opacity-95 shadow-sm bg-amber-50/50 ${sizeClasses[size]} ${className}`}
    >
      <div className="border border-dashed border-amber-500 w-[90%] h-[86%] flex items-center justify-center">
        <span className="tracking-wider">REPARAR</span>
      </div>
    </div>
  );
};
