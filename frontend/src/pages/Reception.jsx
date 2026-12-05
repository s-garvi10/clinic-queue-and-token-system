import { ClipboardList } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import QueuePanel from '../components/QueuePanel';

export default function Reception() {
  return (
    <div className="stack">
      <PageHeader icon={ClipboardList} title="Today's queue">
        View the live queue, call the next patient, and update token statuses.
      </PageHeader>
      <QueuePanel />
    </div>
  );
}