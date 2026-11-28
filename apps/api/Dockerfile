FROM python:3.12-slim-bookworm@sha256:935c3c5b12357a7e10caa9c1e6ca5692344d97cf229832ef584be2cec9fc03df AS api
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt \
    && install -d -m 0770 -o 10001 -g 10001 /bridge
COPY main.py sync.py rwt_files.py save_summary.py worker.py server_data.py player_saves.py ./
USER 10001:10001
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]

FROM mcr.microsoft.com/dotnet/sdk:8.0@sha256:1b955f179b02df4f0eb5fadedaa898cbe44d620a64aab52eec72c8e91d1355b5 AS native-build
WORKDIR /src
COPY native/Source/Server/RTServer.csproj ./Source/Server/
RUN dotnet restore Source/Server/RTServer.csproj -r linux-x64 -p:RuntimeIdentifiers=linux-x64
COPY native-tests/NativePolicyTests.csproj ./native-tests/
RUN dotnet restore native-tests/NativePolicyTests.csproj -p:RuntimeIdentifiers=linux-x64
COPY native/Source ./Source
COPY native-tests ./native-tests
RUN dotnet run --no-restore --project native-tests/NativePolicyTests.csproj -c Release -p:RuntimeIdentifiers=linux-x64 -p:LangVersion=preview -p:WarningLevel=0 \
    && dotnet publish Source/Server/RTServer.csproj -p:RuntimeIdentifiers=linux-x64 -p:LangVersion=preview -c Release -r linux-x64 --self-contained true -p:PublishSingleFile=true -p:PublishReadyToRun=true -p:PublishReadyToRunComposite=false -p:WarningLevel=0 -o /publish

FROM ghcr.io/rimworld-together/rimworld-together:26.10.15.1@sha256:7b34b350f1fdc9a6d436dc8002a2aa8050469a07bc6d146b6c03b93bb1364619 AS rimworld
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
RUN apt-get update && apt-get install -y --no-install-recommends python3 \
    && rm -rf /var/lib/apt/lists/* \
    && install -d -m 0770 -o 10001 -g 10001 /bridge
COPY --from=native-build /publish/RTServer /App/Server/RTServer
COPY supervisor.py rwt_files.py factory_defaults.py world_reset.py player_saves.py server_policy.py /opt/rwt/
RUN --network=none /usr/bin/python3 /opt/rwt/factory_defaults.py
WORKDIR /Data
ENTRYPOINT ["/usr/bin/python3", "/opt/rwt/supervisor.py"]
