function ProfileSection({ icon: Icon, title, description, children }) {
  return (
    <section className="dashboard-card profile-section">
      <div className="card-heading">
        <div>
          <h3>
            {Icon && <Icon size={20} aria-hidden="true" />} {title}
          </h3>
          {description && <p className="muted-text">{description}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

export default ProfileSection;
