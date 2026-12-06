import { forwardRef, type AnchorHTMLAttributes } from 'react';
import { Link } from 'react-router-dom';
import { isExternalHref } from './cx';

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
  href: string;
  state?: unknown;
};

/** Internal paths use the router; absolute / mailto / tel use a plain anchor. */
const SmartLink = forwardRef<HTMLAnchorElement, Props>(function SmartLink(
  { href, state, children, ...rest },
  ref,
) {
  if (isExternalHref(href)) {
    const newTab = /^https?:/i.test(href) && rest.target === '_blank';
    return (
      <a
        ref={ref}
        href={href}
        {...rest}
        rel={newTab ? 'noopener noreferrer' : rest.rel}
      >
        {children}
      </a>
    );
  }
  return (
    <Link ref={ref} to={href} state={state} {...rest}>
      {children}
    </Link>
  );
});

export default SmartLink;
