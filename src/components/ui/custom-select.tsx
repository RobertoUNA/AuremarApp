'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

export interface CustomSelectOption {
  readonly value: string;
  readonly label: string;
}

interface CustomSelectProps {
  readonly id?: string;
  readonly name?: string;
  readonly value?: string;
  readonly defaultValue?: string;
  readonly onChange?: (value: string) => void;
  readonly options: readonly CustomSelectOption[];
  readonly placeholder?: string;
  readonly ariaLabel?: string;
  readonly disabled?: boolean;
  readonly className?: string;
}

/**
 * Accessible custom droplist styled with Route 5 tokens (Opción A · Popover Preciso).
 */
export function CustomSelect({
  id,
  name,
  value,
  defaultValue,
  onChange,
  options,
  placeholder = 'Seleccionar...',
  ariaLabel,
  disabled = false,
  className = '',
}: CustomSelectProps) {
  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = useState<string>(
    defaultValue ?? options[0]?.value ?? '',
  );
  const currentValue = isControlled ? value : internalValue;

  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(() =>
    Math.max(
      0,
      options.findIndex((opt) => opt.value === currentValue),
    ),
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const selectedOption = options.find((opt) => opt.value === currentValue);

  useEffect(() => {
    if (!isOpen) return;

    function handleOutsideClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isOpen]);

  function selectOption(nextValue: string) {
    if (!isControlled) {
      setInternalValue(nextValue);
    }
    onChange?.(nextValue);
    setIsOpen(false);
  }

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled || options.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!isOpen) {
        const currentIdx = options.findIndex((opt) => opt.value === currentValue);
        setHighlightedIndex(currentIdx >= 0 ? currentIdx : 0);
        setIsOpen(true);
      } else {
        setHighlightedIndex((idx) => (idx + 1) % options.length);
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen) {
        const currentIdx = options.findIndex((opt) => opt.value === currentValue);
        setHighlightedIndex(currentIdx >= 0 ? currentIdx : options.length - 1);
        setIsOpen(true);
      } else {
        setHighlightedIndex((idx) => (idx - 1 + options.length) % options.length);
      }
      return;
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!isOpen) {
        const currentIdx = options.findIndex((opt) => opt.value === currentValue);
        setHighlightedIndex(currentIdx >= 0 ? currentIdx : 0);
        setIsOpen(true);
      } else {
        const chosen = options[highlightedIndex];
        if (chosen) {
          selectOption(chosen.value);
        }
      }
      return;
    }

    if (event.key === 'Escape' && isOpen) {
      event.preventDefault();
      setIsOpen(false);
    }
  }

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      {name && <input type="hidden" name={name} value={currentValue} />}

      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        onClick={() => {
          if (disabled) return;
          if (!isOpen) {
            const currentIdx = options.findIndex((opt) => opt.value === currentValue);
            setHighlightedIndex(currentIdx >= 0 ? currentIdx : 0);
          }
          setIsOpen((prev) => !prev);
        }}
        onKeyDown={handleTriggerKeyDown}
        className="input-precise flex items-center justify-between gap-2 text-left cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span className={selectedOption ? 'truncate text-ink' : 'truncate text-muted'}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
          className={`shrink-0 text-muted transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {isOpen && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute left-0 right-0 z-50 mt-1.5 max-h-60 overflow-y-auto rounded-[var(--card-radius)] border border-border-strong bg-surface p-1 shadow-lg"
        >
          {options.length === 0 ? (
            <li className="px-3 py-2 text-xs text-muted">Sin opciones disponibles</li>
          ) : (
            options.map((option, index) => {
              const isSelected = option.value === currentValue;
              const isHighlighted = index === highlightedIndex;

              return (
                <li
                  key={option.value}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlightedIndex(index)}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    selectOption(option.value);
                  }}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-[var(--input-radius)] px-3 py-2 text-sm transition-colors ${
                    isSelected
                      ? 'bg-soft font-semibold text-soft-fg'
                      : isHighlighted
                        ? 'bg-soft/70 text-ink'
                        : 'text-ink hover:bg-soft/60'
                  }`}
                >
                  <span className="truncate">{option.label}</span>
                  {isSelected && (
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      aria-hidden="true"
                      className="shrink-0 text-primary"
                    >
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  )}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
