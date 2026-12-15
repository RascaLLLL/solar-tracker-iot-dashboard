import { CheckCircle2, Info, XCircle } from 'lucide-react';
import { useDevice } from '../context/DeviceContext';

const ICON = { success: CheckCircle2, error: XCircle, info: Info };

export default function Toasts() {
  const { toasts } = useDevice();
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => {
        const Icon = ICON[t.type] || Info;
        return (
          <div key={t.id} className={`toast ${t.type}`}>
            <Icon />
            {t.msg}
          </div>
        );
      })}
    </div>
  );
}
