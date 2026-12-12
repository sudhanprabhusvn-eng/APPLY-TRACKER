import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Send,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  APPLICATION_STATUS_TONE,
  INTERVIEW_STATUS_TONE,
} from '../../utils/constants.js';
import { Badge } from './Badge.jsx';

const STATUS_ICONS = {
  Applied: Send,
  Shortlisted: Sparkles,
  Interview: CalendarClock,
  Selected: CheckCircle2,
  Rejected: XCircle,
  Scheduled: CalendarClock,
  Completed: CheckCircle2,
  Cancelled: XCircle,
  Rescheduled: Clock,
};

/**
 * Accessible status badge displaying both semantic tone and an explicit icon + text label.
 */
export function StatusBadge({ status, kind = 'application', className }) {
  const toneMap =
    kind === 'interview' ? INTERVIEW_STATUS_TONE : APPLICATION_STATUS_TONE;
  const tone = toneMap[status] || 'neutral';
  const Icon = STATUS_ICONS[status] || Clock;

  return (
    <Badge tone={tone} className={className}>
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{status || 'Unknown'}</span>
    </Badge>
  );
}

export default StatusBadge;
