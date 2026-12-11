import React from 'react';

interface CodigoEquipoProps {
  /** Código ya formateado (por ejemplo R-04 o #09). */
  texto: string;
  /** Mismas clases que tenía el código como texto (color, tamaño, bordes). */
  className: string;
  /** Si se informa, el código es un botón que abre la trazabilidad del equipo. */
  onClick?: () => void;
}

/**
 * Código del equipo. Con onClick se vuelve un botón que abre su historial
 * (la zona de toque se amplía por encima y por debajo para usarlo con el dedo).
 */
export const CodigoEquipo: React.FC<CodigoEquipoProps> = ({ texto, className, onClick }) => {
  if (!onClick) return <span className={className}>{texto}</span>;
  return (
    <button
      type="button"
      onClick={onClick}
      title="Ver la trazabilidad del equipo"
      aria-label={`Ver la trazabilidad del equipo ${texto}`}
      className={`${className} relative cursor-pointer underline decoration-dotted decoration-1 underline-offset-2 hover:ring-2 hover:ring-cpvs-blue/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cpvs-blue transition-shadow after:absolute after:-inset-x-1 after:-inset-y-2.5 after:content-['']`}
    >
      {texto}
    </button>
  );
};
