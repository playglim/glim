interface ConfirmDeleteDialogProps {
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDeleteDialog({ onConfirm, onCancel }: ConfirmDeleteDialogProps) {
  return (
    <div className="confirm-overlay" onClick={onCancel}>
      <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
        <p className="confirm-text">Delete this tile?</p>
        <div className="confirm-buttons">
          <button className="confirm-btn confirm-btn-cancel" onClick={onCancel}>Cancel</button>
          <button className="confirm-btn confirm-btn-delete" onClick={onConfirm}>Delete</button>
        </div>
      </div>
    </div>
  );
}
