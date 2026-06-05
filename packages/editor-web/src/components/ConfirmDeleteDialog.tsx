interface ConfirmDeleteDialogProps {
  onConfirm: () => void;
  onCancel: () => void;
  message?: string;
}

export function ConfirmDeleteDialog({ onConfirm, onCancel, message = 'Delete this tile?' }: ConfirmDeleteDialogProps) {
  return (
    <div className="confirm-overlay" onClick={onCancel}>
      <div className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-text"
        onClick={(e) => e.stopPropagation()}>
        <p className="confirm-text" id="confirm-text">{message}</p>
        <div className="confirm-buttons">
          <button className="confirm-btn confirm-btn-cancel" onClick={onCancel} autoFocus>Cancel</button>
          <button className="confirm-btn confirm-btn-delete" onClick={onConfirm}>Delete</button>
        </div>
      </div>
    </div>
  );
}
