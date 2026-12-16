import { useState } from "react";
import { Camera, Check, FileText } from "lucide-react";
const receipts = [
  ["Plaza Vea", "B001-348", "87.40"],
  ["Osaka", "F001-128", "184.00"],
  ["Primax", "B003-541", "60.00"],
] as const;
export default function ProductDemo() {
  const [confirmed, confirm] = useState(false);
  const [reviewing, review] = useState(false);
  return (
    <div className="product-demo">
      <div className="phone">
        <div className="phone-top">
          <strong>konti</strong>
          <span className="avatar">K</span>
        </div>
        <div className="phone-content">
          <div className="month-label">Paquete de septiembre</div>
          <h3>S/ {confirmed ? "331.40" : "271.40"}</h3>
          <p className="phone-subtitle">{confirmed ? "3 listos" : "2 listos · 1 por revisar"}</p>
          <div className="receipt-list">
            {receipts.map(([name, number, amount]) => (
              <div className="mini-receipt" key={number}>
                <span className="mini-receipt-icon">
                  <FileText size={18} />
                </span>
                <div>
                  <strong>{name}</strong>
                  <small>{number}</small>
                </div>
                <b>{amount}</b>
              </div>
            ))}
          </div>
          {reviewing && <p className="phone-info">Primax · 22/09 · IGV S/ 9.15</p>}
          {confirmed ? (
            <div className="phone-info">
              <Check size={16} />
              CSV y fotos listos para compartir.
            </div>
          ) : (
            <button
              type="button"
              className="demo-capture-button"
              onClick={() => {
                if (reviewing) confirm(true);
                review(!reviewing);
              }}
            >
              {reviewing ? "Correcto" : "Revisar Primax"}
            </button>
          )}
        </div>
        <div className="phone-bottom">
          <span>Comprobantes</span>
          <button
            type="button"
            aria-label="Repetir ejemplo"
            className="phone-camera"
            onClick={() => {
              confirm(false);
              review(false);
            }}
          >
            <Camera size={20} />
          </button>
          <span>Perfil</span>
        </div>
      </div>
      <p className="demo-disclaimer">Ejemplo interactivo · datos ilustrativos</p>
    </div>
  );
}
