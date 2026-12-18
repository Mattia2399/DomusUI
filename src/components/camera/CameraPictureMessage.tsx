import React from 'react';
import { RotateCw } from 'lucide-react';
import './camera.css';

/** What the picture says when it is not a picture: the same words as the viewer. */
export function CameraPictureMessage({ icon, title, hint, action }: { icon?: React.ReactNode; title: string; hint?: string; action?: { label: string; onPress: () => void } }) {
  return (
    <div className="camera-message">
      {icon}
      <b>{title}</b>
      {hint ? <span>{hint}</span> : null}
      {action ? (
        <button type="button" className="camera-message-action" onClick={action.onPress}>
          <RotateCw size={15} strokeWidth={2.2} aria-hidden="true" />
          {action.label}
        </button>
      ) : null}
    </div>
  );
}

export default CameraPictureMessage;
