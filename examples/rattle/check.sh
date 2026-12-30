#!/usr/bin/env bash
set -euo pipefail
version=$(rattle-check --version)
echo "$version"
grep -q 3237c1496bb7566637d2bacf51c67d8c984d4e56 <<< "$version"
echo "f33002fbf311d44a0c1d4df229dbcbed5bdb06e401a992fb12f615fdc35747e0  /opt/rattle/bin/rattle" | sha256sum -c -
cd "$(mktemp -d)"
mkdir coupon
cp -R /experiment/{src,proofs,specs} coupon/
check() {
  local rc=0
  rattle-check --proved coupon >log 2>&1 || rc=$?
  if [[ $2 == pass && $rc == 0 ]] && grep -q 'every proof obligation was discharged' log; then
    echo "$1: proofs accepted"
  elif [[ $2 == reject && $rc == 1 ]] && grep -Eq 'goal .*returns|goal .*ensures' log; then
    echo "$1: postcondition rejected as expected"
  else
    echo "$1: unexpected status $rc"
    grep -Ei 'error|goal |failed|exception|counterexample|no proof|obligation|unknown' log | head -25 || true
    exit 1
  fi
}
check correct pass
sed -i 's/if hour < 19/if hour < 18/' coupon/src/lib.rt
check boundary reject
sed -i '/ensures { result ≡ 1 }/d' coupon/src/lib.rt
check weaker pass
mv coupon/src/lib.rt coupon/src/main.rt
printf '\n#[unconfined]\nfn main() { println!("coupon: {}", coupon(18)); }\n' >> coupon/src/main.rt
rattle-run --proved coupon >out 2>log || { grep -Ei 'error|goal |failed' log | head -15; exit 1; }
grep -Fx 'coupon: 0' out
