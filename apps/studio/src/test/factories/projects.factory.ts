import {
  type MyOrganizationOutputDto,
  type MyProjectOutputDto,
  myOrganizationOutputSchema,
  myProjectOutputSchema,
  PROJECT_READ_PERMISSION,
  STUDIO_UI_READ_PERMISSION,
} from "@bayes-platform/studio-contracts"

/** An organization of `GET organizations/mine`, checked against the contract. */
export function buildMyOrganization(
  overrides: Partial<MyOrganizationOutputDto> = {},
): MyOrganizationOutputDto {
  return myOrganizationOutputSchema.parse({
    id: crypto.randomUUID(),
    name: "Product",
    ...overrides,
  })
}

/** A project of `GET projects/mine`, whose Studio the person can open unless `permissions` says otherwise. */
export function buildMyProject(
  organization: MyOrganizationOutputDto,
  overrides: Partial<MyProjectOutputDto> = {},
): MyProjectOutputDto {
  return myProjectOutputSchema.parse({
    id: crypto.randomUUID(),
    name: "Pricing",
    organizationId: organization.id,
    featureFlags: [],
    permissions: [PROJECT_READ_PERMISSION, STUDIO_UI_READ_PERMISSION],
    ...overrides,
  })
}
