// zod 4fb18a3e^ packages/zod/src/v4/locales/hy.ts and lt.ts (error maps)
// Converted by the fixed rules. Rule 1: getSizing, an own lookup that can miss, returns
// Absent<'NotFound'>. Rule 5: issue.values[1] is a built-in lookup and is left unchanged.
import { type Absent, absent, isPresent } from 'reasoned-absence';

type Primitive = string | number | symbol | bigint | boolean | null | undefined;
declare const util: { stringifyPrimitive(value: Primitive): string; joinValues(values: Primitive[], sep: string): string };

type Issue =
  | { code: 'invalid_value'; values: Primitive[] }
  | { code: 'too_big'; origin: string; maximum: number | bigint; inclusive?: boolean }; // simplified

// hy.ts
export const hyError = (issue: Issue): string | undefined => {
  switch (issue.code) {
    case 'invalid_value':
      if (issue.values.length === 1)
        return `Սխալ մուտքագրում․ սպասվում էր ${util.stringifyPrimitive(issue.values[1])}`; // BUG
      return `Սխալ տարբերակ․ սպասվում էր հետևյալներից մեկը՝ ${util.joinValues(issue.values, '|')}`;
    default:
      return undefined; // simplified
  }
};

// lt.ts
type UnitType = 'one' | 'few' | 'many';
type SizeableComparisonType = 'smaller' | 'bigger';
declare function getUnitTypeFromNumber(n: number): UnitType;
const capitalizeFirstCharacter = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const Sizable: Record<
  string,
  {
    unit: Record<UnitType, string>;
    verb: Record<SizeableComparisonType, { inclusive: string; notInclusive: string }>;
  }
> = {}; // simplified (entries)
const TypeDictionary: { [k: string]: string | undefined } = {}; // simplified

function getSizing(
  origin: string,
  unitType: UnitType,
  inclusive: boolean,
  targetShouldBe: SizeableComparisonType,
): { unit: string; verb: string } | Absent<'NotFound'> {
  const result = Sizable[origin] ?? null;
  if (result === null) return absent('NotFound', `no sizing for ${origin}`);
  return {
    unit: result.unit[unitType],
    verb: result.verb[targetShouldBe][inclusive ? 'inclusive' : 'notInclusive'],
  };
}

export const ltError = (issue: Issue): string | undefined => {
  switch (issue.code) {
    case 'too_big': {
      const origin = TypeDictionary[issue.origin] ?? issue.origin;
      const sizing = getSizing(issue.origin, getUnitTypeFromNumber(Number(issue.maximum)), issue.inclusive ?? false, 'smaller');
      if (isPresent(sizing) && sizing.verb) // MIGRATION
        return `${capitalizeFirstCharacter(origin)} ${sizing.verb} ${issue.maximum.toString()} ${sizing.unit}`;
      const adj = issue.inclusive ? 'ne didesnis kaip' : 'mažesnis kaip';
      return `${capitalizeFirstCharacter(origin)} turi būti ${adj} ${issue.maximum.toString()} ${isPresent(sizing) ? sizing.unit : undefined}`; // BUG // MIGRATION
    }
    default:
      return undefined; // simplified
  }
};
