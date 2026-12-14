import type { ReactNode } from "react";
import { MousePointer2, Move, Orbit, ZoomIn } from "lucide-react";
import { MapControlIcon } from "./MapViewIcon";

export function MapNavigationHelp({
  twoDimensional,
  directions,
}: {
  twoDimensional: boolean;
  directions: ReactNode;
}) {
  const instructions = [
    {
      label: "Mover",
      icon: <Move size={19} aria-hidden="true" />,
      mouse: twoDimensional
        ? "Arraste a planta ou use as setas abaixo."
        : "Arraste com o botão direito ou com Shift pressionado.",
      touch: "Arraste com um dedo.",
    },
    {
      label: "Girar e inclinar",
      icon: <Orbit size={19} aria-hidden="true" />,
      mouse: twoDimensional ? "Disponível na visualização 3D." : "Arraste com o botão esquerdo.",
      touch: twoDimensional ? undefined : "Gire ou incline com dois dedos.",
    },
    {
      label: "Aproximar e afastar",
      icon: <ZoomIn size={19} aria-hidden="true" />,
      mouse: "Use a roda do mouse ou os botões + e −.",
      touch: "Junte ou afaste dois dedos.",
    },
    {
      label: "Consultar uma unidade",
      icon: <MousePointer2 size={19} aria-hidden="true" />,
      mouse: "Clique na unidade ou use a busca pelo código.",
      touch: "Toque na unidade sem arrastar.",
    },
    {
      label: "Reenquadrar",
      icon: <MapControlIcon name="frame" />,
      mouse: "Use o alvo para reenquadrar a área ou o pavilhão em inspeção.",
    },
  ];

  return (
    <>
      <ul className="im-map-help-steps">
        {instructions.map(({ label, icon, mouse, touch }) => (
          <li key={label}>
            {icon}
            <div>
              <strong>{label}</strong>
              {touch ? (
                <>
                  <span className="im-map-help-mouse">{mouse}</span>
                  <span className="im-map-help-touch">{touch}</span>
                </>
              ) : (
                <span>{mouse}</span>
              )}
            </div>
          </li>
        ))}
      </ul>
      <div className="im-map-help-directions">
        <strong>Mover com as setas</strong>
        <div className="im-map-pan" role="group" aria-label="Mover o mapa">
          {directions}
        </div>
      </div>
      <p className="im-map-help-mouse im-map-help-shortcuts">
        <kbd>Tab</kbd> percorre os controles. <kbd>Enter</kbd> aciona. <kbd>Esc</kbd> fecha a ajuda.
      </p>
    </>
  );
}
