import {
  FileText,
  GraduationCap,
  HeartPulse,
  ShieldCheck,
  ShoppingBasket,
  Wallet,
} from 'lucide-react';
import { PublicService } from '../types';

export function ServiceIcon({
  icon,
  className = 'w-7 h-7',
}: {
  icon: PublicService['icon'];
  className?: string;
}) {
  switch (icon) {
    case 'file-text':
      return <FileText className={className} aria-hidden="true" />;
    case 'shield-check':
      return <ShieldCheck className={className} aria-hidden="true" />;
    case 'shopping-basket':
      return <ShoppingBasket className={className} aria-hidden="true" />;
    case 'graduation-cap':
      return <GraduationCap className={className} aria-hidden="true" />;
    case 'heart-pulse':
      return <HeartPulse className={className} aria-hidden="true" />;
    case 'wallet':
      return <Wallet className={className} aria-hidden="true" />;
    default:
      return <FileText className={className} aria-hidden="true" />;
  }
}
