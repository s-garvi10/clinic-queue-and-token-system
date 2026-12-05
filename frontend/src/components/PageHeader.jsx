export default function PageHeader({ icon: Icon, title, children }) {
  return (
    <div className="page-head">
      <span className="page-icon">
        <Icon size={26} aria-hidden="true" />
      </span>
      <div>
        <h1>{title}</h1>
        <p>{children}</p>
      </div>
    </div>
  );
}