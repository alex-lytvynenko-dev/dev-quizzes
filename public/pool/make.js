// Short forms for the question pool.
//
// pick: multiple choice. The first option is the correct one.
// fill: type what belongs in the ____ gap. The first answer is the one shown.
//
// `check` tells the tests how to prove the answer (see test/pool.test.js):
//   json     option 1 is the JSON form of the code, the others are not
//   same     option 1 means the same as the code, the others do not
//   valid    only option 1 is valid        invalid  only option 1 is invalid
//   string, number, boolean, null          only option 1 has a value of this type
//   expr     option 1 is the value of the Terraform expression in the code
//   { values, out }                        the Helm template renders to `out`
// A list such as ['json', '1.1'] uses a YAML 1.1 parser.

export const pick = (q, code, options, why, check) => ({ q, code: code || undefined, options, why, check });
export const fill = (q, code, answers, why, check) => ({ q, code, answers: [answers].flat(), why, check });
// name: a fill whose answer is read with any capitals, such as an HTTP header name.
export const name = (...question) => ({ ...fill(...question), anyCase: true });
