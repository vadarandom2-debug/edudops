import type { Article } from "@/data/curriculum";

// Kubernetes module: resources, probes, scaling, rollouts, Helm, AKS and the full production YAML.

export const K8S_HEALTHY: Article = {
  id: "k8s-healthy-scaling",
  slug: "k8s-healthy-scaling",
  title: "Keeping Apps Healthy: Resources, Probes & Scaling",
  description: "Requests and limits, quotas, liveness and readiness probes, manual and automatic scaling, and rolling updates with a one-line undo.",
  week: 7,
  readTime: 15,
  xp: 150,
  tags: ["kubernetes", "probes", "hpa", "scaling", "plain-english"],
  content: `# Keeping Apps Healthy: Resources, Probes & Scaling

Getting the menu service running was step one. Keeping it running on a Friday night, while shipping new versions, is the real job. This lesson covers the four tools Maya relies on: **resources**, **probes**, **scaling** and **rollouts**.

## Requests and Limits: Booking a Table

Kubernetes packs pods onto nodes like a restaurant seats guests. A **request** is a reservation: "save me this much". A **limit** is the ceiling: "never let me take more than this".

[[diagram:k8s-requests-limits]]

| Setting | What it means | If it's exceeded |
|---------|---------------|------------------|
| CPU request | CPU this container is promised | The pod waits as Pending if no node has room |
| CPU limit | The most CPU it may use | The app is slowed down (throttled) |
| Memory request | Memory it is promised | The pod waits as Pending if no node has room |
| Memory limit | The most memory it may use | The container is killed (OOMKilled) and restarted |

\`\`\`yaml
          resources:
            requests:
              cpu: 100m        # 100 millicores = 0.1 of a CPU core
              memory: 128Mi
            limits:
              cpu: 500m        # half a core at most
              memory: 256Mi    # killed above this
\`\`\`

CPU is counted in **millicores**: \`1000m\` is one full core. Memory uses \`Mi\` and \`Gi\`.

\`\`\`bash
kubectl top nodes        # how busy each node is (needs metrics-server)
kubectl top pods         # what each pod really uses: set requests close to this
\`\`\`

A **ResourceQuota** caps a whole namespace, so one team can't use up the cluster:

\`\`\`bash
kubectl create quota dev-quota -n dev --hard=pods=20,requests.cpu=4,requests.memory=8Gi
kubectl get quota -n dev
\`\`\`

## Probes: Asking "Are You OK?"

By default Kubernetes only knows whether the container's process is running. A stuck app that answers nothing still looks "Running". **Probes** are regular check-ups.

[[diagram:k8s-probes]]

| Probe | The question | If it fails |
|-------|--------------|-------------|
| Readiness | Ready to take orders right now? | Taken out of the Service: no traffic, no restart |
| Liveness | Still alive, or stuck? | The container is restarted |
| Startup | Finished starting up yet? | The other probes wait until this one passes |

\`\`\`yaml
          readinessProbe:
            httpGet:
              path: /ready
              port: 3000
            initialDelaySeconds: 5
            periodSeconds: 10
          livenessProbe:
            httpGet:
              path: /health
              port: 3000
            initialDelaySeconds: 15
            periodSeconds: 20
            timeoutSeconds: 5
            failureThreshold: 3     # three fails in a row, then restart
          startupProbe:
            httpGet:
              path: /health
              port: 3000
            failureThreshold: 30    # allow up to 30 x 10s = 5 minutes to start
            periodSeconds: 10
\`\`\`

A probe can also open a port (\`tcpSocket: port: 5432\`, good for databases) or run a command (\`exec: command: ["cat", "/tmp/healthy"]\`).

> Keep liveness checks simple. If /health also checks the database, a database blip restarts every pod at once.

## Scaling: More Cooks for the Rush

By hand:

\`\`\`bash
kubectl scale deployment menu --replicas=6
\`\`\`

Automatically, with a **HorizontalPodAutoscaler (HPA)**:

[[diagram:k8s-hpa-loop]]

\`\`\`bash
kubectl autoscale deployment menu --min=2 --max=10 --cpu-percent=70
kubectl get hpa          # TARGETS 45%/70%, REPLICAS 3
\`\`\`

The same thing as YAML, so it lives in Git:

\`\`\`yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: menu
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: menu
  minReplicas: 2
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70
\`\`\`

The HPA needs **metrics-server** (on minikube: \`minikube addons enable metrics-server\`) and CPU **requests** on the pods, because "70%" means 70% of the request.

What if the nodes themselves are full? Then new pods sit in Pending. The **cluster autoscaler** notices and adds a whole new node, and removes nodes when they're empty again. On AKS you switch it on with \`--enable-cluster-autoscaler --min-count 2 --max-count 5\`.

| Kind of scaling | What grows | Who does it |
|-----------------|-----------|-------------|
| Manual | Pods | You, with kubectl scale |
| HPA | Pods | Kubernetes, based on CPU or memory |
| Cluster autoscaler | Nodes (VMs) | The cloud, when pods don't fit |

## Rolling Updates and the Undo Button

[[diagram:k8s-rolling-update]]

\`\`\`bash
kubectl set image deployment/menu menu=rocketpizzaacr.azurecr.io/menu:1.4.3
kubectl annotate deployment/menu kubernetes.io/change-cause="1.4.3: add vegan filter"
kubectl rollout status deployment/menu      # watch it roll
kubectl rollout history deployment/menu     # every revision and its change-cause
kubectl rollout undo deployment/menu        # back to the previous version
kubectl rollout undo deployment/menu --to-revision=2
kubectl rollout pause deployment/menu       # batch several changes...
kubectl rollout resume deployment/menu      # ...then roll them out together
\`\`\`

Readiness probes make rolling updates safe: Kubernetes only removes an old pod once the new one says it's ready. A broken version never takes all the traffic.

## When It Breaks: OOMKilled on Friday

At 7:10 p.m. the menu pods start restarting every few minutes.

\`\`\`bash
kubectl get pods
# menu-6c9f-2xkqp   1/1   Running   4 (2m ago)   3h

kubectl describe pod menu-6c9f-2xkqp
#   Last State:  Terminated
#     Reason:    OOMKilled
\`\`\`

**OOMKilled** means the container went over its memory limit. The new photo feature loads every pizza image into memory, and Friday traffic pushed it past 256Mi. Maya does two things:

1. **Now:** \`kubectl rollout undo deployment/menu\`. The old version is back in a minute.
2. **Next week:** Leo fixes the memory use, the team measures real usage with \`kubectl top pods\`, and sets the limit with some headroom.

## Try It Yourself

1. Add requests, limits and both probes to your minikube Deployment. Apply it and read \`kubectl describe pod\`.
2. Point the liveness probe at a path that doesn't exist. Watch the RESTARTS column climb, then fix it.
3. Enable metrics-server, create an HPA with min 2 and max 8, and watch \`kubectl get hpa -w\`.
4. Update the image, watch \`rollout status\`, then \`rollout undo\` and confirm the old image is back.

## Key Takeaways

- **Requests** reserve room; **limits** set the ceiling. Over the memory limit means OOMKilled.
- **Readiness** controls traffic; **liveness** controls restarts; **startup** protects slow starters.
- The **HPA** adds pods; the **cluster autoscaler** adds nodes.
- Every update is a rollout with history, and \`kubectl rollout undo\` is your undo button.`,
};

export const K8S_HELM_AKS: Article = {
  id: "k8s-helm-aks",
  slug: "k8s-helm-aks",
  title: "Helm & AKS: Packaging Apps and Running Them on Azure",
  description: "Package many YAML files into one Helm chart, run Kubernetes on Azure with AKS, the complete production YAML and a kubectl cheat sheet.",
  week: 7,
  readTime: 15,
  xp: 150,
  tags: ["kubernetes", "helm", "aks", "azure", "plain-english"],
  content: `# Helm & AKS: Packaging Apps and Running Them on Azure

Rocket Pizza's menu service now needs a Deployment, a Service, a ConfigMap, a Secret, an HPA and an Ingress: six files, times three environments. Copying them around is how mistakes happen. **Helm** packages them. **AKS** gives them a real home in Azure.

## Helm: The App Store for Kubernetes

Think of a recipe with blanks: "bake for ___ minutes at ___ degrees". A **Helm chart** is a set of YAML templates with blanks. A **values** file fills the blanks. Helm puts them together and installs the result as a **release** it can upgrade or roll back.

[[diagram:k8s-helm]]

| Helm word | What it means |
|-----------|---------------|
| Chart | A package of templated YAML files |
| Values | The answers that fill the blanks (replicas, image tag, ...) |
| Release | One installed copy of a chart, with a revision number |
| Repository | A shop where charts are published |

\`\`\`bash
# install Helm (macOS: brew install helm)
curl https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 | bash
helm version

# use ready-made charts from the community
helm repo add ingress-nginx https://kubernetes.github.io/ingress-nginx
helm repo update
helm install web-entry ingress-nginx/ingress-nginx -n ingress --create-namespace

# manage releases
helm list -A                          # everything installed
helm status web-entry -n ingress
helm upgrade web-entry ingress-nginx/ingress-nginx -n ingress
helm history web-entry -n ingress     # revisions
helm rollback web-entry 1 -n ingress  # back to revision 1
helm uninstall web-entry -n ingress
\`\`\`

## Your Own Chart

\`\`\`bash
helm create menu       # makes a starter chart
\`\`\`

| File | What it holds |
|------|---------------|
| \`Chart.yaml\` | The chart's name and version |
| \`values.yaml\` | Default answers for the blanks |
| \`templates/\` | The YAML files, with blanks like \`{{ .Values.replicaCount }}\` |

\`\`\`yaml
# values.yaml (defaults)
replicaCount: 2
image:
  repository: rocketpizzaacr.azurecr.io/menu
  tag: "1.4.2"
\`\`\`

\`\`\`bash
helm template ./menu                                  # preview the YAML, install nothing
helm install menu-prod ./menu -f values-prod.yaml     # production answers
helm upgrade menu-prod ./menu --set image.tag=1.4.3   # ship a new version
\`\`\`

One chart, three small values files (dev, staging, prod). The differences between environments are now easy to read and review.

## AKS: Kubernetes That Azure Runs for You

Running the control plane yourself means patching, backups and 3 a.m. pages. **Azure Kubernetes Service (AKS)** runs and patches the control plane for you. You choose and pay for the worker nodes, and AKS plugs into Azure's registry, monitoring, Key Vault and sign-in (Entra ID).

[[diagram:k8s-aks]]

\`\`\`bash
az login
az group create --name rocketpizza-rg --location westeurope

az aks create \\
  --resource-group rocketpizza-rg \\
  --name rocketpizza-aks \\
  --node-count 2 \\
  --node-vm-size Standard_B2s \\
  --enable-cluster-autoscaler --min-count 2 --max-count 5 \\
  --attach-acr rocketpizzaacr \\
  --generate-ssh-keys

az aks get-credentials --resource-group rocketpizza-rg --name rocketpizza-aks
kubectl get nodes                         # you're now talking to AKS
kubectl apply -f deployment.yaml -f service.yaml
kubectl get service menu -w               # wait for Azure to hand out an EXTERNAL-IP
\`\`\`

| Flag | What it means |
|------|---------------|
| \`--node-count 2\` | Start with two worker VMs |
| \`--node-vm-size Standard_B2s\` | Small, cheap VMs (2 CPUs, 4 GB) for learning |
| \`--enable-cluster-autoscaler\` | Add or remove nodes automatically, between min and max |
| \`--attach-acr\` | Let the nodes pull private images from your ACR |
| \`az aks get-credentials\` | Add the cluster to your kubeconfig so kubectl can talk to it |

Day-to-day management:

\`\`\`bash
az aks show -g rocketpizza-rg -n rocketpizza-aks -o table
az aks scale -g rocketpizza-rg -n rocketpizza-aks --node-count 3
az aks nodepool add -g rocketpizza-rg --cluster-name rocketpizza-aks --name bigpool --node-vm-size Standard_D4s_v5 --node-count 1
az aks stop  -g rocketpizza-rg -n rocketpizza-aks     # learning cluster? stop it overnight to save money
az aks start -g rocketpizza-rg -n rocketpizza-aks
az aks delete -g rocketpizza-rg -n rocketpizza-aks --yes
\`\`\`

A **node pool** is a group of identical VMs. Use extra pools for different needs, such as bigger machines for heavy jobs.

## The Complete Production Deployment

Everything from this module in one file:

\`\`\`yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: menu
  namespace: production
  labels: { app: menu, team: menu }
  annotations:
    kubernetes.io/change-cause: "1.4.3: add vegan filter"
spec:
  replicas: 3
  selector:
    matchLabels: { app: menu }
  strategy:
    type: RollingUpdate
    rollingUpdate: { maxSurge: 1, maxUnavailable: 0 }
  template:
    metadata:
      labels: { app: menu }
    spec:
      containers:
        - name: menu
          image: rocketpizzaacr.azurecr.io/menu:1.4.3
          ports: [{ containerPort: 3000 }]
          envFrom: [{ configMapRef: { name: menu-config } }]
          env:
            - name: DB_PASSWORD
              valueFrom: { secretKeyRef: { name: menu-secrets, key: DB_PASSWORD } }
          resources:
            requests: { cpu: 100m, memory: 128Mi }
            limits: { cpu: 500m, memory: 256Mi }
          readinessProbe:
            httpGet: { path: /ready, port: 3000 }
            periodSeconds: 10
          livenessProbe:
            httpGet: { path: /health, port: 3000 }
            initialDelaySeconds: 15
            periodSeconds: 20
\`\`\`

| Part | Lesson where you learned it |
|------|-----------------------------|
| namespace, labels | [Kubernetes Architecture](/learn/k8s-architecture) |
| replicas, strategy, Service | [Pods, Deployments, Services & Config](/learn/k8s-pods-services-config) |
| envFrom, secretKeyRef | [Pods, Deployments, Services & Config](/learn/k8s-pods-services-config) |
| resources, probes | [Keeping Apps Healthy](/learn/k8s-healthy-scaling) |

## kubectl Cheat Sheet

| Command | What it does |
|---------|--------------|
| \`kubectl get pods -o wide\` | Pods with their node and IP |
| \`kubectl get all -A\` | Everything, in every namespace |
| \`kubectl describe pod NAME\` | Details plus recent events |
| \`kubectl logs -f NAME\` | Follow logs |
| \`kubectl exec -it NAME -- sh\` | Shell inside a pod |
| \`kubectl apply -f FILE\` | Create or update from YAML |
| \`kubectl delete -f FILE\` | Remove what the file created |
| \`kubectl scale deploy/NAME --replicas=5\` | Change the number of copies |
| \`kubectl set image deploy/NAME c=img:tag\` | Start a rolling update |
| \`kubectl rollout undo deploy/NAME\` | Undo the last update |
| \`kubectl top pods\` | Real CPU and memory use |
| \`kubectl get events --sort-by=.lastTimestamp\` | What just happened in the cluster |
| \`kubectl port-forward deploy/NAME 8080:3000\` | Reach a pod from your laptop |
| \`kubectl run debug --image=busybox -it --rm -- sh\` | A throwaway debugging pod |
| \`kubectl config current-context\` | Which cluster am I on? |

## When It Breaks: ImagePullBackOff on AKS

The first deploy to AKS hangs:

\`\`\`bash
kubectl get pods
# menu-5d8b-x2p9q   0/1   ImagePullBackOff   0   2m
kubectl describe pod menu-5d8b-x2p9q
#   Failed to pull image "rocketpizzaacr.azurecr.io/menu:1.4.3": 401 Unauthorized
\`\`\`

The cluster was created without \`--attach-acr\`, so the nodes aren't allowed into the private registry. One command fixes it:

\`\`\`bash
az aks update -g rocketpizza-rg -n rocketpizza-aks --attach-acr rocketpizzaacr
kubectl rollout restart deployment/menu
\`\`\`

If the message says "not found" instead, check the image name and tag for typos with \`az acr repository show-tags\`.

## Try It Yourself

1. Install Helm, run \`helm create menu\` and read \`values.yaml\` and \`templates/deployment.yaml\`.
2. Run \`helm template ./menu --set replicaCount=4\` and find the 4 in the output.
3. Install it on minikube, upgrade it with a new value, check \`helm history\`, then \`helm rollback\`.
4. Got an Azure account? Create a small AKS cluster, deploy the menu, open its EXTERNAL-IP, then **delete the cluster** so it doesn't cost you money.

## Key Takeaways

- **Helm** turns many YAML files into one chart; values change per environment; releases can be rolled back.
- **AKS** runs the control plane for you; you manage nodes, node pools and your apps.
- \`--attach-acr\` lets AKS pull private images; \`az aks get-credentials\` connects kubectl.
- Stop or delete practice clusters: cloud bills keep running while you sleep.`,
};
