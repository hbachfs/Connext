import { forwardRef } from 'react';
import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import './radix-overlays.css';

export function TooltipProvider({ children, delayDuration = 350 }) {
  return (
    <TooltipPrimitive.Provider delayDuration={delayDuration} skipDelayDuration={200}>
      {children}
    </TooltipPrimitive.Provider>
  );
}

const Tooltip = forwardRef(function Tooltip(
  { children, content, side = 'top', sideOffset = 6, delayDuration = 350, ...triggerProps },
  ref,
) {
  return (
    <TooltipPrimitive.Provider>
      <TooltipPrimitive.Root delayDuration={delayDuration}>
        <TooltipPrimitive.Trigger asChild {...triggerProps} ref={ref}>
          {children}
        </TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content
            className="cnx-tooltip-content"
            side={side}
            sideOffset={sideOffset}
            collisionPadding={8}
          >
            {content}
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  );
});

export default Tooltip;
