import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, Loader2, AlertCircle } from 'lucide-react';
import { formsApi, PublicForm, FormField } from '../services/forms';

export function PublicFormPage() {
  const { slug } = useParams();
  const [form, setForm] = useState<PublicForm | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    if (!slug) return;
    loadForm();
  }, [slug]);

  async function loadForm() {
    try {
      const data = await formsApi.getPublicForm(slug!);
      setForm(data);
    } catch {
      setError('Form not found or no longer accepting responses.');
    } finally {
      setIsLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form || isSubmitting) return;

    // Validate required fields
    for (const field of form.fields) {
      if (field.required && !values[field.id]) {
        setError(`"${field.label}" is required`);
        return;
      }
    }

    setIsSubmitting(true);
    setError(null);

    try {
      // Map field IDs back to column IDs for submission
      const columnValues: Record<string, unknown> = {};
      for (const field of form.fields) {
        if (values[field.id] !== undefined) {
          // The backend expects values keyed by columnId, but public form uses field.id
          // Since field.id maps to the original field definition, we pass as-is
          // The backend getPublicForm strips columnId, so we use the field.id which IS the columnId
          columnValues[field.id] = values[field.id];
        }
      }

      const result = await formsApi.submitPublicForm(slug!, columnValues);
      setSuccessMessage(result.message);
      setSubmitted(true);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Failed to submit form. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  function updateValue(fieldId: string, value: unknown) {
    setValues((prev) => ({ ...prev, [fieldId]: value }));
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      </div>
    );
  }

  if (!form || (error && !submitted)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <AlertCircle className="h-12 w-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">{error || 'Form not found'}</p>
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center max-w-md px-6">
          <CheckCircle2 className="h-16 w-16 text-green-500 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Submitted!</h2>
          <p className="text-gray-600">{successMessage}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div
          className="rounded-t-xl p-8 text-white"
          style={{ backgroundColor: form.headerColor }}
        >
          {form.logoUrl && (
            <img src={form.logoUrl} alt="" className="h-10 mb-4" />
          )}
          <h1 className="text-2xl font-bold">{form.name}</h1>
          {form.description && (
            <p className="mt-2 text-white/80">{form.description}</p>
          )}
        </div>

        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-b-xl shadow-sm border border-gray-200 p-8 space-y-6"
        >
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-600">
              {error}
            </div>
          )}

          {form.fields.map((field) => (
            <FormFieldInput
              key={field.id}
              field={field}
              value={values[field.id]}
              onChange={(val) => updateValue(field.id, val)}
            />
          ))}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3 px-6 text-white font-medium rounded-lg transition-colors disabled:opacity-50"
            style={{ backgroundColor: form.headerColor }}
          >
            {isSubmitting ? (
              <span className="flex items-center justify-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                Submitting...
              </span>
            ) : (
              form.submitLabel
            )}
          </button>
        </form>

        <p className="text-center text-xs text-gray-400 mt-4">
          Powered by Omega Board
        </p>
      </div>
    </div>
  );
}

// ============================================================================
// FIELD RENDERER
// ============================================================================

function FormFieldInput({
  field,
  value,
  onChange,
}: {
  field: FormField;
  value: unknown;
  onChange: (val: unknown) => void;
}) {
  const label = (
    <label className="block text-sm font-medium text-gray-700 mb-1">
      {field.label}
      {field.required && <span className="text-red-500 ml-1">*</span>}
    </label>
  );

  const helpText = field.helpText && (
    <p className="text-xs text-gray-400 mt-1">{field.helpText}</p>
  );

  const inputClass = 'w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm';

  switch (field.type) {
    case 'TEXT':
    case 'EMAIL':
    case 'PHONE':
    case 'URL':
      return (
        <div>
          {label}
          <input
            type={field.type === 'EMAIL' ? 'email' : field.type === 'URL' ? 'url' : field.type === 'PHONE' ? 'tel' : 'text'}
            className={inputClass}
            value={(value as string) || ''}
            onChange={(e) => onChange(e.target.value)}
            required={field.required}
            placeholder={`Enter ${field.label.toLowerCase()}`}
          />
          {helpText}
        </div>
      );

    case 'LONG_TEXT':
      return (
        <div>
          {label}
          <textarea
            className={`${inputClass} min-h-[100px]`}
            value={(value as string) || ''}
            onChange={(e) => onChange(e.target.value)}
            required={field.required}
            placeholder={`Enter ${field.label.toLowerCase()}`}
          />
          {helpText}
        </div>
      );

    case 'NUMBER':
      return (
        <div>
          {label}
          <input
            type="number"
            className={inputClass}
            value={(value as number) ?? ''}
            onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
            required={field.required}
          />
          {helpText}
        </div>
      );

    case 'DATE':
      return (
        <div>
          {label}
          <input
            type="date"
            className={inputClass}
            value={(value as string) || ''}
            onChange={(e) => onChange(e.target.value)}
            required={field.required}
          />
          {helpText}
        </div>
      );

    case 'CHECKBOX':
      return (
        <div className="flex items-start gap-3">
          <input
            type="checkbox"
            checked={(value as boolean) || false}
            onChange={(e) => onChange(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
          />
          <div>
            <span className="text-sm font-medium text-gray-700">{field.label}</span>
            {field.required && <span className="text-red-500 ml-1">*</span>}
            {helpText}
          </div>
        </div>
      );

    case 'RATING':
      return (
        <div>
          {label}
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => onChange(star === value ? 0 : star)}
                className={`text-2xl ${star <= (value as number || 0) ? 'text-yellow-400' : 'text-gray-300'}`}
              >
                ★
              </button>
            ))}
          </div>
          {helpText}
        </div>
      );

    case 'STATUS':
    case 'PRIORITY':
    case 'DROPDOWN': {
      const settings = field.settings as any;
      const options = settings?.labels || settings?.options || [];
      return (
        <div>
          {label}
          <select
            className={inputClass}
            value={(value as any)?.label || (value as string) || ''}
            onChange={(e) => {
              const selected = options.find((o: any) => o.label === e.target.value);
              onChange(selected ? { label: selected.label, color: selected.color } : e.target.value);
            }}
            required={field.required}
          >
            <option value="">Select...</option>
            {options.map((opt: any) => (
              <option key={opt.id} value={opt.label}>{opt.label}</option>
            ))}
          </select>
          {helpText}
        </div>
      );
    }

    default:
      return (
        <div>
          {label}
          <input
            type="text"
            className={inputClass}
            value={(value as string) || ''}
            onChange={(e) => onChange(e.target.value)}
            required={field.required}
          />
          {helpText}
        </div>
      );
  }
}
