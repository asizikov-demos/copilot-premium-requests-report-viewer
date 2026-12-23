import { SearchIcon } from '@primer/octicons-react';
import { FormControl, TextInput } from '@primer/react';

import { SelectPanelDropdown } from '@/components/primitives/SelectPanelDropdown';

export const ALL_FILTERS_VALUE = '__all__';
export const NO_COST_CENTERS_FILTER_VALUE = '__no_cost_centers__';

interface UserFiltersProps {
  hasApps: boolean;
  searchQuery: string;
  organizationOptions: string[];
  costCenterOptions: string[];
  planOptions: string[];
  selectedOrganization: string;
  selectedCostCenter: string;
  selectedPlan: string;
  onSearchChange: (value: string) => void;
  onOrganizationChange: (value: string) => void;
  onCostCenterChange: (value: string) => void;
  onPlanChange: (value: string) => void;
}

export function UserFilters({
  hasApps,
  searchQuery,
  organizationOptions,
  costCenterOptions,
  planOptions,
  selectedOrganization,
  selectedCostCenter,
  selectedPlan,
  onSearchChange,
  onOrganizationChange,
  onCostCenterChange,
  onPlanChange,
}: UserFiltersProps) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-end gap-3">
      <FormControl>
        <FormControl.Label>{hasApps ? 'Search users and apps' : 'Search users'}</FormControl.Label>
        <TextInput
          block
          size="large"
          leadingVisual={SearchIcon}
          value={searchQuery}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder={hasApps ? 'Filter by user or app client ID...' : 'Filter by username...'}
          className="min-w-56"
        />
      </FormControl>

      {organizationOptions.length > 0 && (
        <SelectPanelDropdown
          label="Organization"
          value={selectedOrganization}
          onChange={onOrganizationChange}
          className="min-w-56"
          filterLabel="Filter organizations"
          options={[
            { value: ALL_FILTERS_VALUE, label: 'All organizations' },
            ...organizationOptions.map((organization) => ({ value: organization, label: organization })),
          ]}
        />
      )}

      {costCenterOptions.length > 0 && (
        <SelectPanelDropdown
          label="Cost center"
          value={selectedCostCenter}
          onChange={onCostCenterChange}
          className="min-w-56"
          filterLabel="Filter cost centers"
          options={[
            { value: ALL_FILTERS_VALUE, label: 'All cost centers' },
            { value: NO_COST_CENTERS_FILTER_VALUE, label: 'No cost centers' },
            ...costCenterOptions.map((costCenter) => ({ value: costCenter, label: costCenter })),
          ]}
        />
      )}

      {planOptions.length > 1 && (
        <SelectPanelDropdown
          label="Copilot Plan"
          value={selectedPlan}
          onChange={onPlanChange}
          className="min-w-56"
          filterLabel="Filter plans"
          options={[
            { value: ALL_FILTERS_VALUE, label: 'All plans' },
            ...planOptions.map((plan) => ({ value: plan, label: plan })),
          ]}
        />
      )}
    </div>
  );
}
