import * as PopoverPrimitive from '@radix-ui/react-popover';
import './radix-overlays.css';

export default function Popover({
  trigger,
  children,
  open,
  onOpenChange,
  onEscapeKeyDown,
  onCloseAutoFocus,
  side = 'bottom',
  align = 'center',
  sideOffset = 8,
  contentClassName = '',
}) {
  return (
    <PopoverPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <PopoverPrimitive.Trigger asChild>{trigger}</PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          className={`cnx-popover-content ${contentClassName}`.trim()}
          side={side}
          align={align}
          sideOffset={sideOffset}
          collisionPadding={12}
          avoidCollisions
          onEscapeKeyDown={onEscapeKeyDown}
          onCloseAutoFocus={onCloseAutoFocus}
        >
          {children}
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
