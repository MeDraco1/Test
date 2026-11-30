const MAX_TOKENS = 256;
const MAX_INTEGER_DIGITS = 10000;
const MAX_POWER = 1000n;

const FUNCTIONS = new Set([
	'sin', 'cos', 'tan', 'asin', 'acos', 'atan',
	'sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh',
	'sqrt', 'cbrt', 'ln', 'log', 'log2', 'exp', 'abs', 'floor', 'ceil', 'round',
]);

const absBigInt = (value) => value < 0n ? -value : value;

function gcd(left, right) {
	let a = absBigInt(left);
	let b = absBigInt(right);
	while (b !== 0n) [a, b] = [b, a % b];
	return a || 1n;
}

function makeValue(numerator, denominator = 1n, approximate = false) {
	if (denominator === 0n) throw new Error('Cannot divide by zero.');
	if (denominator < 0n) {
		numerator = -numerator;
		denominator = -denominator;
	}
	if (numerator === 0n) return { n: 0n, d: 1n, approximate };
	const divisor = gcd(numerator, denominator);
	const n = numerator / divisor;
	const d = denominator / divisor;
	if (n.toString().length > MAX_INTEGER_DIGITS || d.toString().length > MAX_INTEGER_DIGITS) {
		throw new Error('That result is too large to calculate exactly.');
	}
	return { n, d, approximate };
}

export const zeroValue = () => makeValue(0n);

function parseDecimal(source, approximate = false) {
	const match = source.match(/^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i);
	if (!match || (!match[2] && !match[3])) throw new Error(`Invalid number: ${source}`);
	const exponent = Number(match[4] || 0);
	if (!Number.isInteger(exponent) || Math.abs(exponent) > MAX_INTEGER_DIGITS) {
		throw new Error('Number exponent is outside the supported range.');
	}
	const fraction = match[3] || '';
	const digits = `${match[2] || '0'}${fraction}`.replace(/^0+(?=\d)/, '') || '0';
	let numerator = BigInt(digits);
	if (match[1] === '-') numerator = -numerator;
	const scale = fraction.length - exponent;
	if (scale >= 0) return makeValue(numerator, 10n ** BigInt(scale), approximate);
	return makeValue(numerator * (10n ** BigInt(-scale)), 1n, approximate);
}

function roundQuotient(numerator, denominator) {
	const quotient = numerator / denominator;
	const remainder = numerator % denominator;
	return remainder * 2n >= denominator ? quotient + 1n : quotient;
}

function decimalExponent(numerator, denominator) {
	let exponent = numerator.toString().length - denominator.toString().length;
	if (exponent >= 0) {
		if (numerator < denominator * (10n ** BigInt(exponent))) exponent--;
	} else if (numerator * (10n ** BigInt(-exponent)) < denominator) {
		exponent--;
	}
	return exponent;
}

function normalizedDecimal(value) {
	const numerator = absBigInt(value.n);
	if (numerator === 0n) throw new Error('A positive value is required.');
	const exponent = decimalExponent(numerator, value.d);
	const normalized = exponent >= 0
		? makeValue(numerator, value.d * (10n ** BigInt(exponent)), value.approximate)
		: makeValue(numerator * (10n ** BigInt(-exponent)), value.d, value.approximate);
	return { exponent, mantissa: Number(formatValue(normalized, 17)) };
}

function naturalLogPositive(value) {
	if (value.n <= 0n) throw new Error('Logarithms require a value greater than zero.');
	const { exponent, mantissa } = normalizedDecimal(value);
	return exponent * Math.LN10 + Math.log(mantissa);
}

function exactIntegerLog(value, base) {
	let numerator = value.n;
	let denominator = value.d;
	let exponent = 0;
	while (numerator > 1n && numerator % base === 0n) { numerator /= base; exponent++; }
	while (denominator > 1n && denominator % base === 0n) { denominator /= base; exponent--; }
	return numerator === 1n && denominator === 1n ? exponent : null;
}

function significantDigits(value, precision) {
	const numerator = absBigInt(value.n);
	if (numerator === 0n) return { sign: '', digits: '0', exponent: 0 };
	let exponent = decimalExponent(numerator, value.d);
	const shift = precision - 1 - exponent;
	const scaledNumerator = shift >= 0 ? numerator * (10n ** BigInt(shift)) : numerator;
	const scaledDenominator = shift >= 0 ? value.d : value.d * (10n ** BigInt(-shift));
	let rounded = roundQuotient(scaledNumerator, scaledDenominator);
	if (rounded >= 10n ** BigInt(precision)) {
		rounded /= 10n;
		exponent++;
	}
	return {
		sign: value.n < 0n ? '-' : '',
		digits: rounded.toString().padStart(precision, '0'),
		exponent,
	};
}

function trimFraction(source) {
	return source.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}

export function formatValue(value, precision = 15) {
	if (!value || value.n === 0n) return '0';
	const { sign, digits, exponent } = significantDigits(value, precision);
	const significant = digits.replace(/0+$/, '') || '0';
	if (exponent >= precision || exponent <= -7) {
		const mantissa = significant.length > 1 ? `${significant[0]}.${significant.slice(1)}` : significant;
		return `${sign}${mantissa}e${exponent >= 0 ? '+' : ''}${exponent}`;
	}
	if (exponent < 0) return `${sign}0.${'0'.repeat(-exponent - 1)}${significant}`;
	const decimalPosition = exponent + 1;
	const whole = significant.slice(0, decimalPosition) || '0';
	const paddedWhole = whole + '0'.repeat(Math.max(0, decimalPosition - whole.length));
	const fraction = significant.slice(decimalPosition);
	return sign + (fraction ? trimFraction(`${paddedWhole}.${fraction}`) : paddedWhole);
}

function toNumber(value) {
	return Number(formatValue(value, 17));
}

function fromNumber(number, approximate = true) {
	if (!Number.isFinite(number)) throw new Error('The result is outside the calculator’s supported range.');
	if (Object.is(number, -0)) number = 0;
	return parseDecimal(number.toPrecision(17), approximate);
}

function fromScaledNumber(mantissa, exponent) {
	if (!Number.isFinite(mantissa) || mantissa === 0) {
		if (mantissa === 0) return zeroValue();
		throw new Error('The result is outside the calculator’s supported range.');
	}
	let normalized = mantissa;
	let scale = exponent;
	while (Math.abs(normalized) >= 10) { normalized /= 10; scale++; }
	while (Math.abs(normalized) < 1) { normalized *= 10; scale--; }
	if (!Number.isInteger(scale) || Math.abs(scale) > MAX_INTEGER_DIGITS) {
		throw new Error('The result is outside the calculator’s supported range.');
	}
	return parseDecimal(`${normalized.toPrecision(17)}e${scale}`, true);
}

export function serializeValue(value) {
	return value ? {
		n: value.n.toString(),
		d: value.d.toString(),
		approximate: Boolean(value.approximate),
		symbol: ['e', 'pi'].includes(value.symbol) ? value.symbol : null,
	} : null;
}

export function deserializeValue(value) {
	if (!value || typeof value.n !== 'string' || typeof value.d !== 'string' || !/^[-]?\d+$/.test(value.n) || !/^\d+$/.test(value.d)) return null;
	try {
		const restored = makeValue(BigInt(value.n), BigInt(value.d), Boolean(value.approximate));
		if (['e', 'pi'].includes(value.symbol)) restored.symbol = value.symbol;
		return restored;
	}
	catch { return null; }
}

export function addValues(left, right) {
	return makeValue(left.n * right.d + right.n * left.d, left.d * right.d, left.approximate || right.approximate);
}

export function subtractValues(left, right) {
	return makeValue(left.n * right.d - right.n * left.d, left.d * right.d, left.approximate || right.approximate);
}

function multiply(left, right) {
	return makeValue(left.n * right.n, left.d * right.d, left.approximate || right.approximate);
}

function divide(left, right) {
	if (right.n === 0n) throw new Error('Cannot divide by zero.');
	return makeValue(left.n * right.d, left.d * right.n, left.approximate || right.approximate);
}

function modulo(left, right) {
	if (right.n === 0n) throw new Error('Cannot take a remainder by zero.');
	const quotient = (left.n * right.d) / (left.d * right.n);
	return subtractValues(left, multiply(makeValue(quotient), right));
}

function integerSquareRoot(value) {
	if (value < 2n) return value;
	let current = value;
	let next = (current + 1n) / 2n;
	while (next < current) {
		current = next;
		next = (current + value / current) / 2n;
	}
	return current;
}

function integerCubeRoot(value) {
	if (value < 0n) return -integerCubeRoot(-value);
	if (value < 2n) return value;
	let current = 1n << BigInt(Math.ceil(value.toString(2).length / 3));
	while (true) {
		const next = (2n * current + value / (current * current)) / 3n;
		if (next >= current) return current;
		current = next;
	}
}

function power(base, exponent) {
	if (base.symbol === 'e') return scaledExponential(toNumber(exponent));

	if (exponent.d === 1n) {
		const integerExponent = exponent.n;
		if (absBigInt(integerExponent) > MAX_POWER) throw new Error('Integer powers are limited to an exponent of 1,000.');
		if (integerExponent === 0n) return makeValue(1n);
		if (integerExponent < 0n && base.n === 0n) throw new Error('Zero cannot be raised to a negative power.');
		if (base.n === 0n) return zeroValue();
		if (base.approximate) {
			const negativeBase = base.n < 0n;
			const magnitudeBase = makeValue(absBigInt(base.n), base.d, base.approximate);
			const baseNumber = toNumber(magnitudeBase);
			const exponentNumber = Number(integerExponent);
			const direct = Number.isFinite(baseNumber) && baseNumber > 0 ? Math.pow(baseNumber, exponentNumber) : 0;
			let result = Number.isFinite(direct) && direct > 0
				? fromNumber(direct, true)
				: scaledExponential(exponentNumber * naturalLogPositive(magnitudeBase));
			if (negativeBase && absBigInt(integerExponent) % 2n === 1n) result = makeValue(-result.n, result.d, true);
			return result;
		}
		const magnitude = absBigInt(integerExponent);
		if (magnitude !== 0n && (base.n.toString().length * Number(magnitude) > MAX_INTEGER_DIGITS || base.d.toString().length * Number(magnitude) > MAX_INTEGER_DIGITS)) {
			throw new Error('That power would create a result that is too large.');
		}
		if (integerExponent < 0n) return makeValue(base.d ** magnitude, base.n ** magnitude, base.approximate || exponent.approximate);
		return makeValue(base.n ** magnitude, base.d ** magnitude, base.approximate || exponent.approximate);
	}

	const exponentNumber = toNumber(exponent);
	if (!Number.isFinite(exponentNumber)) throw new Error('That power is outside the supported range.');
	if (base.n === 0n) {
		if (exponent.n < 0n) throw new Error('Zero cannot be raised to a negative power.');
		return zeroValue();
	}
	const negativeBase = base.n < 0n;
	if (negativeBase && exponent.d % 2n === 0n) throw new Error('A negative base needs an odd-denominator exponent for a real result.');
	if ((exponent.d === 2n || exponent.d === 3n) && absBigInt(exponent.n) <= MAX_POWER) {
		const root = applyFunction(exponent.d === 2n ? 'sqrt' : 'cbrt', base, 'RAD');
		return power(root, makeValue(exponent.n, 1n, exponent.approximate));
	}
	const magnitudeBase = makeValue(absBigInt(base.n), base.d, base.approximate);
	const baseNumber = toNumber(magnitudeBase);
	const direct = Number.isFinite(baseNumber) && baseNumber > 0 ? Math.pow(baseNumber, exponentNumber) : 0;
	let result = Number.isFinite(direct) && direct > 0
		? fromNumber(direct, true)
		: scaledExponential(exponentNumber * naturalLogPositive(magnitudeBase));
	if (negativeBase && absBigInt(exponent.n) % 2n === 1n) result = makeValue(-result.n, result.d, true);
	return result;
}

function roundInteger(value) {
	const quotient = value.n / value.d;
	const remainder = value.n % value.d;
	if (absBigInt(remainder) * 2n < value.d) return makeValue(quotient, 1n, value.approximate);
	return makeValue(quotient + (value.n < 0n ? -1n : 1n), 1n, value.approximate);
}

function floorInteger(value) {
	let quotient = value.n / value.d;
	if (value.n < 0n && value.n % value.d !== 0n) quotient--;
	return makeValue(quotient, 1n, value.approximate);
}

function ceilInteger(value) {
	let quotient = value.n / value.d;
	if (value.n > 0n && value.n % value.d !== 0n) quotient++;
	return makeValue(quotient, 1n, value.approximate);
}

function factorial(value) {
	if (value.d !== 1n || value.n < 0n || value.n > 1000n) {
		throw new Error('Factorial requires an integer from 0 to 1,000.');
	}
	let result = 1n;
	for (let factor = 2n; factor <= value.n; factor++) result *= factor;
	return makeValue(result, 1n, value.approximate);
}

function trigInput(value, angleMode) {
	const number = toNumber(value);
	if (!Number.isFinite(number)) throw new Error('The angle is outside the supported range.');
	return angleMode === 'DEG' ? number * (Math.PI / 180) : number;
}

function quarterTurnIndex(value, angleMode, radians) {
	if (angleMode === 'DEG') {
		const quarterTurn = 90n * value.d;
		if ((value.n % quarterTurn) === 0n) {
			const turns = value.n / quarterTurn;
			return Number((turns % 4n + 4n) % 4n);
		}
		return null;
	}
	const turns = radians / (Math.PI / 2);
	const nearest = Math.round(turns);
	if (value.n === 0n) return 0;
	if (radians === 0) return null;
	if (!value.approximate) return null;
	return radians === nearest * (Math.PI / 2) ? ((nearest % 4) + 4) % 4 : null;
}

function degreePoleOffset(value) {
	const period = 180n * value.d;
	let remainder = value.n % period;
	if (remainder < 0n) remainder += period;
	return makeValue(remainder - 90n * value.d, value.d, value.approximate);
}

function scaledExponential(value) {
	if (!Number.isFinite(value)) throw new Error('The result is outside the calculator’s supported range.');
	if (value === 0) return makeValue(1n);
	if (Math.abs(value) > MAX_INTEGER_DIGITS * Math.LN10) {
		throw new Error('The result is outside the calculator’s supported range.');
	}

	const steps = Math.max(1, Math.ceil(Math.abs(value) / 500));
	const initial = Math.exp(value / steps);
	let baseExponent = Math.floor(Math.log10(initial));
	let baseMantissa = initial / (10 ** baseExponent);
	while (baseMantissa >= 10) { baseMantissa /= 10; baseExponent++; }
	while (baseMantissa < 1) { baseMantissa *= 10; baseExponent--; }
	let resultMantissa = 1;
	let resultExponent = 0;
	let remaining = steps;
	while (remaining > 0) {
		if (remaining % 2 === 1) {
			resultMantissa *= baseMantissa;
			resultExponent += baseExponent;
			if (resultMantissa >= 10) { resultMantissa /= 10; resultExponent++; }
		}
		remaining = Math.floor(remaining / 2);
		if (remaining) {
			baseMantissa *= baseMantissa;
			baseExponent *= 2;
			if (baseMantissa >= 10) { baseMantissa /= 10; baseExponent++; }
		}
	}
	return fromScaledNumber(resultMantissa, resultExponent);
}

function applyFunction(name, value, angleMode) {
	if (name === 'abs') return makeValue(absBigInt(value.n), value.d, value.approximate);
	if (name === 'floor') return floorInteger(value);
	if (name === 'ceil') return ceilInteger(value);
	if (name === 'round') return roundInteger(value);
	if (name === 'sqrt') {
		if (value.n < 0n) throw new Error('Square root requires a value of zero or greater.');
		const numeratorRoot = integerSquareRoot(value.n);
		const denominatorRoot = integerSquareRoot(value.d);
		if (numeratorRoot * numeratorRoot === value.n && denominatorRoot * denominatorRoot === value.d) {
			return makeValue(numeratorRoot, denominatorRoot, value.approximate);
		}
		const exponent = decimalExponent(value.n, value.d);
		const mantissa = exponent >= 0
			? makeValue(value.n, value.d * (10n ** BigInt(exponent)), true)
			: makeValue(value.n * (10n ** BigInt(-exponent)), value.d, true);
		const evenExponent = exponent - (Math.abs(exponent % 2));
		const adjustedMantissa = exponent === evenExponent ? mantissa : multiply(mantissa, makeValue(10n));
		const result = Math.sqrt(toNumber(adjustedMantissa));
		return fromScaledNumber(result, evenExponent / 2);
	}
	if (name === 'cbrt') {
		const numeratorRoot = integerCubeRoot(absBigInt(value.n));
		const denominatorRoot = integerCubeRoot(value.d);
		if (numeratorRoot ** 3n === absBigInt(value.n) && denominatorRoot ** 3n === value.d) {
			return makeValue(value.n < 0n ? -numeratorRoot : numeratorRoot, denominatorRoot, value.approximate);
		}
		const exponent = decimalExponent(absBigInt(value.n), value.d);
		const remainder = ((exponent % 3) + 3) % 3;
		const mantissa = exponent >= 0
			? makeValue(absBigInt(value.n), value.d * (10n ** BigInt(exponent)), true)
			: makeValue(absBigInt(value.n) * (10n ** BigInt(-exponent)), value.d, true);
		const adjustedMantissa = remainder ? multiply(mantissa, makeValue(10n ** BigInt(remainder))) : mantissa;
		const magnitude = Math.cbrt(toNumber(adjustedMantissa));
		return fromScaledNumber(value.n < 0n ? -magnitude : magnitude, (exponent - remainder) / 3);
	}

	if (name === 'sin' || name === 'cos' || name === 'tan') {
		const radians = trigInput(value, angleMode);
		if (Math.abs(radians) > 1e12) throw new Error('This angle is too large for accurate trigonometric reduction.');
		const quarterTurn = quarterTurnIndex(value, angleMode, radians);
		if (quarterTurn !== null) {
			if (name === 'tan') {
				if (quarterTurn % 2 === 1) throw new Error('Tangent is undefined at this angle.');
				return zeroValue();
			}
			const exact = name === 'sin'
				? [0, 1, 0, -1][quarterTurn]
				: [1, 0, -1, 0][quarterTurn];
			return makeValue(BigInt(exact), 1n, value.approximate);
		}
		if (name === 'tan' && angleMode === 'DEG') {
			const offsetDegrees = degreePoleOffset(value);
			if (offsetDegrees.n !== 0n && decimalExponent(absBigInt(offsetDegrees.n), offsetDegrees.d) < 0) {
				const offsetRadians = multiply(offsetDegrees, fromNumber(Math.PI / 180, true));
				if (decimalExponent(absBigInt(offsetRadians.n), offsetRadians.d) < -8) {
					const result = divide(makeValue(-1n), offsetRadians);
					return makeValue(result.n, result.d, true);
				}
				const offset = toNumber(offsetRadians);
				return fromNumber(-Math.cos(offset) / Math.sin(offset), true);
			}
		}
		if (value.n !== 0n && decimalExponent(absBigInt(value.n), value.d) < -8) {
			if (name === 'cos') return makeValue(1n, 1n, true);
			const smallAngle = angleMode === 'DEG' ? multiply(value, fromNumber(Math.PI / 180, true)) : value;
			return makeValue(smallAngle.n, smallAngle.d, true);
		}
		let result = Math[name](radians);
		return fromNumber(result, true);
	}
	if (name === 'asin' || name === 'acos' || name === 'atan') {
		const number = toNumber(value);
		if ((name === 'asin' || name === 'acos') && (value.n < -value.d || value.n > value.d)) throw new Error(`${name} requires a value from −1 to 1.`);
		if (name === 'acos' && value.n === value.d) return zeroValue();
		if (value.n === 0n) {
			if (name === 'asin' || name === 'atan') return zeroValue();
			if (name === 'acos' && angleMode === 'DEG') return makeValue(90n, 1n, value.approximate);
		}
		if (angleMode === 'DEG' && absBigInt(value.n) === value.d) {
			if (name === 'asin') return makeValue(value.n < 0n ? -90n : 90n, 1n, value.approximate);
			if (name === 'acos') return makeValue(180n, 1n, value.approximate);
		}
		if (name === 'atan' && angleMode === 'DEG' && absBigInt(value.n) === value.d) {
			return makeValue(value.n < 0n ? -45n : 45n, 1n, value.approximate);
		}
		if (name === 'acos' && number === 1 && value.n < value.d) {
			const delta = subtractValues(makeValue(1n), value);
			const small = applyFunction('sqrt', multiply(makeValue(2n), delta), angleMode);
			return angleMode === 'DEG' ? multiply(small, fromNumber(180 / Math.PI, true)) : small;
		}
		if (name === 'acos' && number === -1 && value.n > -value.d) {
			const delta = addValues(makeValue(1n), value);
			const small = applyFunction('sqrt', multiply(makeValue(2n), delta), angleMode);
			return angleMode === 'DEG'
				? subtractValues(makeValue(180n), multiply(small, fromNumber(180 / Math.PI, true)))
				: subtractValues(fromNumber(Math.PI, true), small);
		}
		if ((name === 'asin' || name === 'atan') && value.n !== 0n && (number === 0 || decimalExponent(absBigInt(value.n), value.d) < -300)) {
			return angleMode === 'DEG' ? multiply(value, fromNumber(180 / Math.PI, true)) : makeValue(value.n, value.d, true);
		}
		const radians = Math[name](number);
		return fromNumber(angleMode === 'DEG' ? radians * (180 / Math.PI) : radians, true);
	}
	if (name === 'ln' || name === 'log' || name === 'log2') {
		if (value.n === value.d) return zeroValue();
		if (name === 'log' || name === 'log2') {
			const exact = exactIntegerLog(value, name === 'log' ? 10n : 2n);
			if (exact !== null) return makeValue(BigInt(exact), 1n, value.approximate);
		}
		const deltaFromOne = subtractValues(value, makeValue(1n));
		const deltaNumber = toNumber(deltaFromOne);
		if (absBigInt(deltaFromOne.n) !== 0n && Math.abs(deltaNumber) < 1e-8) {
			const factor = name === 'ln' ? 1 : name === 'log' ? 1 / Math.LN10 : 1 / Math.LN2;
			if (Math.abs(deltaNumber) < 1e-300) {
				const scaled = name === 'ln' ? deltaFromOne : multiply(deltaFromOne, fromNumber(factor, true));
				return makeValue(scaled.n, scaled.d, true);
			}
			return fromNumber(Math.log1p(deltaNumber) * factor, true);
		}
		const naturalLog = naturalLogPositive(value);
		const result = name === 'ln' ? naturalLog : name === 'log' ? naturalLog / Math.LN10 : naturalLog / Math.LN2;
		return fromNumber(result, true);
	}
	if (name === 'exp') return scaledExponential(toNumber(value));
	if (name === 'sinh' || name === 'cosh') {
		if (value.n === 0n) return name === 'sinh' ? zeroValue() : makeValue(1n);
		const number = toNumber(value);
		if (!Number.isFinite(number)) throw new Error('The result is outside the calculator’s supported range.');
		if (Math.abs(number) > 20) {
			const result = divide(scaledExponential(Math.abs(number)), makeValue(2n));
			return name === 'sinh' && number < 0 ? makeValue(-result.n, result.d, true) : result;
		}
		if (name === 'sinh' && value.n !== 0n && (number === 0 || decimalExponent(absBigInt(value.n), value.d) < -300)) return makeValue(value.n, value.d, true);
		return fromNumber(Math[name](number), true);
	}
	if (name === 'tanh') {
		if (value.n === 0n) return zeroValue();
		const number = toNumber(value);
		if (value.n !== 0n && (number === 0 || decimalExponent(absBigInt(value.n), value.d) < -300)) return makeValue(value.n, value.d, true);
		return fromNumber(Math.tanh(number), true);
	}
	if (name === 'asinh') {
		if (value.n === 0n) return zeroValue();
		const number = toNumber(value);
		if (value.n !== 0n && (number === 0 || decimalExponent(absBigInt(value.n), value.d) < -300)) return makeValue(value.n, value.d, true);
		if (!Number.isFinite(number)) {
			const result = naturalLogPositive(makeValue(absBigInt(value.n), value.d, value.approximate)) + Math.LN2;
			return fromNumber(value.n < 0n ? -result : result, true);
		}
		return fromNumber(Math.asinh(number), true);
	}
	if (name === 'acosh') {
		if (value.n < value.d) throw new Error('acosh requires a value of 1 or greater.');
		if (value.n === value.d) return zeroValue();
		const number = toNumber(value);
		if (number === 1 && value.n > value.d) {
			const delta = subtractValues(value, makeValue(1n));
			return applyFunction('sqrt', multiply(makeValue(2n), delta), angleMode);
		}
		if (!Number.isFinite(number)) return fromNumber(naturalLogPositive(value) + Math.LN2, true);
		return fromNumber(Math.acosh(number), true);
	}
	if (name === 'atanh') {
		if (value.n <= -value.d || value.n >= value.d) throw new Error('atanh requires a value strictly between −1 and 1.');
		if (value.n === 0n) return zeroValue();
		if (value.n !== 0n && decimalExponent(absBigInt(value.n), value.d) < -300) return makeValue(value.n, value.d, true);
		const number = toNumber(value);
		if (Math.abs(number) < 1e-8) {
			if (number === 0 && value.n !== 0n) return makeValue(value.n, value.d, true);
			return fromNumber(Math.atanh(number), true);
		}
		const numerator = naturalLogPositive(addValues(makeValue(1n), value));
		const denominator = naturalLogPositive(subtractValues(makeValue(1n), value));
		return fromNumber((numerator - denominator) / 2, true);
	}
	throw new Error(`Unknown function: ${name}`);
}

function tokenize(source) {
	if (source.length > 512) throw new Error('Expressions are limited to 512 characters.');
	const tokens = [];
	let cursor = 0;
	const input = source.replace(/[×]/g, '*').replace(/[÷]/g, '/').replace(/[−–]/g, '-').replace(/[π]/g, 'pi').replace(/[√]/g, 'sqrt');
	while (cursor < input.length) {
		const remaining = input.slice(cursor);
		if (/^\s+/.test(remaining)) {
			cursor += remaining.match(/^\s+/)[0].length;
			continue;
		}
		const number = remaining.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i);
		if (number) {
			tokens.push({ type: 'number', value: number[0] });
			cursor += number[0].length;
			continue;
		}
		const identifier = remaining.match(/^(?:log2|[a-z]+)/i);
		if (identifier) {
			const name = identifier[0].toLowerCase();
			if (FUNCTIONS.has(name)) tokens.push({ type: 'function', value: name });
			else if (['pi', 'e'].includes(name)) tokens.push({ type: 'constant', value: name });
			else if (name === 'ans') tokens.push({ type: 'answer', value: name });
			else if (name === 'mem') tokens.push({ type: 'memory', value: name });
			else if (name === 'mod') tokens.push({ type: 'operator', value: name });
			else throw new Error(`Unknown name: ${identifier[0]}`);
			cursor += identifier[0].length;
			continue;
		}
		const character = input[cursor];
		if ('+-*/^!%'.includes(character)) tokens.push({ type: 'operator', value: character });
		else if (character === '(') tokens.push({ type: 'left', value: character });
		else if (character === ')') tokens.push({ type: 'right', value: character });
		else throw new Error(`Character “${character}” is not supported.`);
		cursor++;
		if (tokens.length > MAX_TOKENS) throw new Error('That expression has too many parts.');
	}
	if (tokens.length > MAX_TOKENS) throw new Error('That expression has too many parts.');

	const expanded = [];
	const endsValue = (token) => token && (
		['number', 'constant', 'answer', 'memory', 'right'].includes(token.type) ||
		(token.type === 'operator' && ['!', '%'].includes(token.value))
	);
	const startsValue = (token) => token && ['number', 'constant', 'answer', 'memory', 'function', 'left'].includes(token.type);
	for (const token of tokens) {
		if (endsValue(expanded.at(-1)) && startsValue(token)) expanded.push({ type: 'operator', value: '*' });
		expanded.push(token);
	}
	return expanded;
}

class Parser {
	constructor(tokens, context) {
		this.tokens = tokens;
		this.context = context;
		this.position = 0;
	}

	peek() { return this.tokens[this.position]; }
	match(type, value) {
		const token = this.peek();
		if (token && token.type === type && (value === undefined || token.value === value)) {
			this.position++;
			return token;
		}
		return null;
	}
	need(type, value, message) {
		const token = this.match(type, value);
		if (!token) throw new Error(message);
		return token;
	}

	parse() {
		if (!this.tokens.length) throw new Error('Enter an expression to calculate.');
		const value = this.additive();
		if (this.peek()) throw new Error(`Unexpected “${this.peek().value}”.`);
		return value;
	}

	additive() {
		let value = this.multiplicative();
		while (true) {
			if (this.match('operator', '+')) {
				const right = this.multiplicative();
				value = right.percentage ? addValues(value, multiply(value, right)) : addValues(value, right);
			} else if (this.match('operator', '-')) {
				const right = this.multiplicative();
				value = right.percentage ? subtractValues(value, multiply(value, right)) : subtractValues(value, right);
			}
			else break;
		}
		return value;
	}

	multiplicative() {
		let value = this.unary();
		while (true) {
			if (this.match('operator', '*')) value = multiply(value, this.unary());
			else if (this.match('operator', '/')) value = divide(value, this.unary());
			else if (this.match('operator', 'mod')) value = modulo(value, this.unary());
			else break;
		}
		return value;
	}

	unary() {
		if (this.match('operator', '+')) return this.unary();
		if (this.match('operator', '-')) {
			const value = this.unary();
			const negative = makeValue(-value.n, value.d, value.approximate);
			if (value.percentage) negative.percentage = true;
			return negative;
		}
		return this.power();
	}

	power() {
		const base = this.postfix();
		if (!this.match('operator', '^')) return base;
		return power(base, this.unary());
	}

	postfix() {
		let value = this.primary();
		while (true) {
			if (this.match('operator', '!')) value = factorial(value);
			else if (this.match('operator', '%')) {
				value = divide(value, makeValue(100n));
				value.percentage = true;
			}
			else break;
		}
		return value;
	}

	primary() {
		const number = this.match('number');
		if (number) return parseDecimal(number.value);
		const constant = this.match('constant');
		if (constant) {
			const value = fromNumber(constant.value === 'pi' ? Math.PI : Math.E, true);
			value.symbol = constant.value;
			return value;
		}
		if (this.match('answer')) return this.context.answer || zeroValue();
		if (this.match('memory')) {
			if (!this.context.memory) throw new Error('Calculator memory is empty.');
			return this.context.memory;
		}
		const left = this.match('left');
		if (left) {
			const value = this.additive();
			this.need('right', undefined, 'Close the open parenthesis.');
			return value;
		}
		const fn = this.match('function');
		if (fn) {
			this.need('left', undefined, `${fn.value} needs a value in parentheses.`);
			const argument = this.additive();
			this.need('right', undefined, 'Close the function’s parenthesis.');
			return applyFunction(fn.value, argument, this.context.angleMode || 'DEG');
		}
		if (!this.peek()) throw new Error('The expression is incomplete.');
		throw new Error(`Expected a number or function before “${this.peek().value}”.`);
	}
}

export function parseExpression(source, context = {}) {
	return new Parser(tokenize(String(source)), context).parse();
}
