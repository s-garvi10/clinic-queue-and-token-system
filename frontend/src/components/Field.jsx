import { forwardRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

const Field = forwardRef(function Field(
  { id, label, icon: Icon, type = 'text', ...props },
  ref
) {
  const [show, setShow] = useState(false);
  const isPassword = type === 'password';

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="control">
        <Icon size={18} className="lead" aria-hidden="true" />
        <input
          ref={ref}
          id={id}
          name={id}
          type={isPassword && show ? 'text' : type}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            className="icon-btn"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? 'Hide password' : 'Show password'}
          >
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
    </div>
  );
});

export default Field;