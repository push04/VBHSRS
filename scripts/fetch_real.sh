#!/bin/sh
# Downloads open datasets (CC BY 4.0 / US public domain). Sequential, identifies itself, resumes partial files.
UA="ecr-opt-research/0.1 (student research prototype)"
cd "$(dirname "$0")/../agent/data/real" || exit 1
for y in 2019 2020 2021 2022 2023 2024 2025; do
  curl -sL -A "$UA" -C - -o rdt_disruptions/disruptions-$y.csv https://opendata.rijdendetreinen.nl/public/disruptions/disruptions-$y.csv
done
curl -sL -A "$UA" -C - -o fra/form54.csv "https://data.transportation.gov/api/views/85tf-25kj/rows.csv?accessType=DOWNLOAD"
for m in 2023-09 2023-10 2023-11 2023-12 2024-01 2024-02; do
  curl -sL -A "$UA" -C - -o rdt_services/services-$m.csv.gz https://opendata.rijdendetreinen.nl/public/services/services-$m.csv.gz
done
echo DONE > fetch.done
