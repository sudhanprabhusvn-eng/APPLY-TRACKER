import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { ApplicationForm } from '../../components/applications/ApplicationForm.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import applicationService from '../../services/applicationService.js';
import { ROUTES, getApplicationDetailRoute } from '../../utils/routes.js';

/**
 * Page for creating a new job or internship application (`/applications/new`).
 */
export function NewApplicationPage() {
  useDocumentTitle('New Application');
  const navigate = useNavigate();

  const handleCreate = async (payload) => {
    const result = await applicationService.createApplication(payload);
    const createdId = result.application?.id;

    if (createdId) {
      navigate(getApplicationDetailRoute(createdId), {
        replace: true,
        state: { successMessage: result.message },
      });
    } else {
      navigate(ROUTES.APPLICATIONS, {
        replace: true,
        state: { successMessage: result.message },
      });
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <Link
          to={ROUTES.APPLICATIONS}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-ink-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Applications
        </Link>
        <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
          Add Application
        </h1>
        <p className="text-sm text-ink-secondary">
          Record a new internship or job application to track its progress.
        </p>
      </div>

      <ApplicationForm
        submitLabel="Create Application"
        onSubmit={handleCreate}
        onCancel={() => navigate(ROUTES.APPLICATIONS)}
      />
    </div>
  );
}

export default NewApplicationPage;
